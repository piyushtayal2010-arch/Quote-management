const express = require('express');
const path = require('path');
const fs = require('fs');
const bodyParser = require('body-parser');
const puppeteer = require('puppeteer');
const {google} = require('googleapis');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(bodyParser.json({limit: '5mb'}));
app.use(express.static(path.join(__dirname, 'public')));

const CREDENTIALS_PATH = path.join(__dirname, 'credentials.json');
const TOKEN_PATH = path.join(__dirname, 'token.json');
const TMP_DIR = path.join(__dirname, 'tmp');
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR);

// Helper: build simple HTML for quote
function buildQuoteHTML(data){
	const itemsHtml = (data.items || []).map(it => `
		<tr>
			<td>${escapeHtml(it.description)}</td>
			<td style="text-align:right">${Number(it.qty) || 0}</td>
			<td style="text-align:right">${Number(it.unit) || 0}</td>
			<td style="text-align:right">${((Number(it.qty)||0)*(Number(it.unit)||0)).toFixed(2)}</td>
		</tr>
	`).join('');

	const subtotal = (data.items || []).reduce((s,it)=> s + ((Number(it.qty)||0)*(Number(it.unit)||0)), 0);
	const tax = data.tax? subtotal * (Number(data.tax)/100) : 0;
	const total = subtotal + tax;

	return `
	<html>
	<head>
		<meta charset="utf-8"/>
		<title>Quote</title>
		<style>
			body{font-family: Arial, Helvetica, sans-serif; margin: 24px}
			table{width:100%; border-collapse: collapse}
			th, td{border-bottom:1px solid #ddd; padding:8px}
			th{background:#f4f4f4; text-align:left}
			.right{text-align:right}
		</style>
	</head>
	<body>
		<h1>Quote</h1>
		<p><strong>Client:</strong> ${escapeHtml(data.client || '')}</p>
		<p><strong>Date:</strong> ${escapeHtml(data.date || new Date().toLocaleDateString())}</p>
		<table>
			<thead>
				<tr><th>Description</th><th style="width:80px">Qty</th><th style="width:100px">Unit</th><th style="width:120px">Line total</th></tr>
			</thead>
			<tbody>
				${itemsHtml}
			</tbody>
		</table>
		<div style="margin-top:16px; width:300px; float:right">
			<table>
				<tr><td>Subtotal</td><td class="right">${subtotal.toFixed(2)}</td></tr>
				<tr><td>Tax (${data.tax||0}%)</td><td class="right">${tax.toFixed(2)}</td></tr>
				<tr><th>Total</th><th class="right">${total.toFixed(2)}</th></tr>
			</table>
		</div>
	</body>
	</html>
	`;
}

function escapeHtml(str){
	if (!str) return '';
	return String(str)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#039;');
}

// Load credentials helper
function loadCredentials(){
	if (!fs.existsSync(CREDENTIALS_PATH)) return null;
	return JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));
}

// Simple authorization flow: if token.json exists, use it; otherwise user must visit /auth
function getOAuth2Client(){
	const creds = loadCredentials();
	if (!creds) return null;
	const {client_secret, client_id, redirect_uris} = creds.installed || creds.web;
	const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);
	if (fs.existsSync(TOKEN_PATH)){
		const token = JSON.parse(fs.readFileSync(TOKEN_PATH, 'utf8'));
		oAuth2Client.setCredentials(token);
	}
	return oAuth2Client;
}

async function uploadToDrive(oAuth2Client, filePath, fileName){
	const drive = google.drive({version: 'v3', auth: oAuth2Client});
	const res = await drive.files.create({
		requestBody: { name: fileName },
		media: { mimeType: 'application/pdf', body: fs.createReadStream(filePath) }
	});
	return res.data;
}

// Routes
app.get('/auth', (req,res)=>{
	const creds = loadCredentials();
	if (!creds) return res.send('Missing credentials.json. See README.');
	const {client_secret, client_id, redirect_uris} = creds.installed || creds.web;
	const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);
	const SCOPES = ['https://www.googleapis.com/auth/drive.file'];
	const authUrl = oAuth2Client.generateAuthUrl({ access_type: 'offline', scope: SCOPES });
	res.redirect(authUrl);
});

app.get('/oauth2callback', async (req,res) => {
	const code = req.query.code;
	const creds = loadCredentials();
	if (!creds) return res.send('Missing credentials.json.');
	const {client_secret, client_id, redirect_uris} = creds.installed || creds.web;
	const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);
	try{
		const {tokens} = await oAuth2Client.getToken(code);
		fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens));
		res.send('Authentication successful. You can close this window and return to the app.');
	}catch(err){
		console.error(err);
		res.status(500).send('Error while trying to retrieve access token');
	}
});

app.post('/generate', async (req,res) => {
	const data = req.body;
	if (!data) return res.status(400).json({error:'Missing quote data'});

	const html = buildQuoteHTML(data);
	const filename = `quote-${Date.now()}.pdf`;
	const outPath = path.join(TMP_DIR, filename);

	let browser;
	try{
		browser = await puppeteer.launch({args:['--no-sandbox','--disable-setuid-sandbox']});
		const page = await browser.newPage();
		await page.setContent(html, {waitUntil:'networkidle0'});
		await page.pdf({path: outPath, format: 'A4', printBackground: true});
	}catch(err){
		console.error('PDF error', err);
		return res.status(500).json({error:'Failed to generate PDF', details: err.message});
	}finally{
		if (browser) await browser.close();
	}

	// Attempt to upload if credentials/token present
	const oAuth2Client = getOAuth2Client();
	if (!oAuth2Client || !oAuth2Client.credentials || !oAuth2Client.credentials.access_token){
		// Return download link and note that Drive upload not done
		return res.json({
			message: 'PDF generated locally. To enable Drive upload, add credentials.json and perform OAuth (/auth).',
			localPath: `/tmp/${filename}`,
			download: `/download/${filename}`
		});
	}

	try{
		const file = await uploadToDrive(oAuth2Client, outPath, filename);
		return res.json({message:'Uploaded to Google Drive', file});
	}catch(err){
		console.error('Drive upload error', err);
		return res.status(500).json({error:'Upload failed', details: err.message});
	}
});

app.get('/download/:file', (req,res)=>{
	const file = req.params.file;
	const p = path.join(TMP_DIR, file);
	if (!fs.existsSync(p)) return res.status(404).send('Not found');
	res.download(p);
});

app.listen(PORT, ()=> console.log(`Server running on http://localhost:${PORT}`));

// End of index.js
