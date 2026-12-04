(() => {
  const d=window.MLRECORDS, raw=window.MLRECEIPTS, select=document.querySelector("#receipt-choice");
  const examples=[1,3,2,4,753,754,755,756,757,758,1177,1178,1185,1187,"pilot-whole","pilot-first","pilot-last"];
  const records=examples.map(id=>d.rows.find(row=>row[0]===id));
  for(const r of records) select.add(new Option((r[2]?"#"+r[0]:"Kev")+" · "+r[4].toUpperCase()+" · "+r[5],r[0]));
  const requested=new URLSearchParams(location.search).get("row");
  if (records.some(r=>String(r[0])===requested)) select.value=requested;
  function draw(){
    const r=records.find(r=>String(r[0])===select.value);
    const receipt=raw[r[1]],vector=d.vectors[r[1]],winner=vector.indexOf(Math.max(...vector)),word=d.bank[r[7]][winner];
    document.querySelector("#receipt-summary").textContent="Clue "+r[6].toUpperCase()+" · chosen word "+word.toUpperCase()+" ("+(vector[winner]*100).toFixed(2)+"%) · target "+r[4].toUpperCase()+"."+(r[1]!==r[0]?" This outcome reuses the native response from row "+r[1]+".":"");
    document.querySelector("#raw-request").textContent=JSON.stringify(receipt.request,null,2);
    document.querySelector("#raw-reply").textContent=JSON.stringify(JSON.parse(receipt.receipt.http.response),null,2);
    document.querySelector("#receipt-link").href="cases.html?row="+select.value+"#bench";
  }
  select.addEventListener("change",()=>{draw();const page=new URL(location.href);page.hash="receipt";page.searchParams.set("row",select.value);try{history.replaceState(history.state,"",page);}catch{}});
  draw();
})();
