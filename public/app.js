function $(s){return document.querySelector(s)}
const tbody = $('table#items tbody');
const subtotalEl = $('#subtotal');
const taxAmtEl = $('#taxAmt');
const totalEl = $('#total');

function addRow(item={description:'',qty:1,unit:0}){
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><input class="desc" type="text" value="${item.description}"></td>
    <td><input class="qty" type="number" min="0" value="${item.qty}"></td>
    <td><input class="unit" type="number" min="0" step="0.01" value="${item.unit}"></td>
    <td class="line right">0.00</td>
    <td><button class="del">x</button></td>
  `;
  tbody.appendChild(tr);
  tr.querySelectorAll('input').forEach(inp=> inp.addEventListener('input', updateTotals));
  tr.querySelector('.del').addEventListener('click', ()=>{ tr.remove(); updateTotals(); });
  updateTotals();
}

function updateTotals(){
  let sub = 0;
  tbody.querySelectorAll('tr').forEach(tr=>{
    const q = Number(tr.querySelector('.qty').value)||0;
    const u = Number(tr.querySelector('.unit').value)||0;
    const line = q*u;
    sub += line;
    tr.querySelector('.line').textContent = line.toFixed(2);
  });
  const taxP = Number($('#tax').value)||0;
  const tax = sub * (taxP/100);
  const tot = sub + tax;
  subtotalEl.textContent = sub.toFixed(2);
  taxAmtEl.textContent = tax.toFixed(2);
  totalEl.textContent = tot.toFixed(2);
}

$('#add').addEventListener('click', ()=> addRow());
$('#generate').addEventListener('click', async ()=>{
  const items = Array.from(tbody.querySelectorAll('tr')).map(tr=>({
    description: tr.querySelector('.desc').value,
    qty: Number(tr.querySelector('.qty').value)||0,
    unit: Number(tr.querySelector('.unit').value)||0
  }));
  const payload = {
    client: $('#client').value,
    date: $('#date').value,
    tax: Number($('#tax').value)||0,
    items
  };
  const resEl = $('#result'); resEl.textContent = 'Generating...';
  try{
    const r = await fetch('/generate', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)});
    const json = await r.json();
    if (r.ok) {
      if (json.download) {
        resEl.innerHTML = `PDF ready: <a href="${json.download}" target="_blank">download</a><br>${json.message || ''}`;
      } else {
        resEl.textContent = JSON.stringify(json);
      }
    } else {
      resEl.textContent = 'Error: ' + (json.error || JSON.stringify(json));
    }
  }catch(err){
    resEl.textContent = 'Network Error: ' + err.message;
  }
});

// start with one row
addRow({description:'Example item', qty:1, unit:100});
