const [sku='SCR-PXL7A-01',amount='3']=process.argv.slice(2);
const token=process.env.DEMO_ADMIN_TOKEN;
if(!token){console.error('Set DEMO_ADMIN_TOKEN for the server and this script before changing inventory.');process.exitCode=1;}else{
 const url=process.env.SUPPLIER_URL||'http://127.0.0.1:4101';
 try{const r=await fetch(`${url}/api/admin/stock`,{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${token}`},body:JSON.stringify({sku,stock:Number(amount)})});const j=await r.json();console.log(JSON.stringify(j,null,2));if(!j.ok)process.exitCode=1;}catch(e){console.error(e.message);process.exitCode=1;}
}
