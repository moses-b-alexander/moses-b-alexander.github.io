(() => {
  const d=window.MLRECORDS, raw=window.MLRECEIPTS, select=document.querySelector("#receipt-choice");
  const records=d.rows.filter(row=>Object.hasOwn(raw,row[1]));
  const studies=["BASEBALL pilot","Six-letter deletion","Eight-letter halves","Eight-letter alternating"];
  const arms={hidden:"Rule hidden",shown:"Rule shown",whole:"Whole word",first:"First four",last:"Last four",odd:"Odd positions",even:"Even positions"};
  const groups=new Map();
  for(const row of records) {
    const [id,,study,,target,arm]=row;
    if (!groups.has(study)) {
      const group=document.createElement("optgroup");
      group.label=studies[study];
      groups.set(study,group);
      select.append(group);
    }
    groups.get(study).append(new Option((study?"#"+id:"Kev")+" · "+target.toUpperCase()+" · "+arms[arm],id));
  }
  const requested=new URLSearchParams(location.search).get("row");
  if (records.some(r=>String(r[0])===requested)) select.value=requested;
  function draw(){
    const r=records.find(r=>String(r[0])===select.value);
    const receipt=raw[r[1]],vector=d.vectors[r[1]],winner=vector.indexOf(Math.max(...vector)),word=d.bank[r[7]][winner];
    document.querySelector("#receipt-summary").textContent="Clue "+r[6].toUpperCase()+" · chosen word "+word.toUpperCase()+" ("+(vector[winner]*100).toFixed(2)+"%) · target "+r[4].toUpperCase()+"."+(r[1]!==r[0]?" This outcome reuses the native response from row "+r[1]+".":"");
    document.querySelector("#raw-request").textContent=JSON.stringify(receipt.request,null,2);
    document.querySelector("#raw-reply").textContent=JSON.stringify(JSON.parse(receipt.receipt.http.response),null,2);
    document.querySelector("#receipt-link").href="probability-bench.html?row="+encodeURIComponent(select.value);
  }
  select.addEventListener("change",()=>{draw();const page=new URL(location.href);page.hash="receipt";page.searchParams.set("row",select.value);try{history.replaceState(history.state,"",page);}catch{}});
  draw();
  document.querySelector("#receipt-link").textContent="Inspect this probability distribution";
})();
