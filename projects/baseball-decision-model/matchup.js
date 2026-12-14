// Local viewer bookkeeping only. No ID, seed or private setting goes to predict().
(() => {
  "use strict";
  const lab=globalThis.FlightLab;
  const version="flight-lab/1";
  const solo=Object.freeze({seasonTag:"lab-v1",gameTag:"single-pitch",pitchNumber:1,seed:17,
    pitcherId:"lab-pitcher",hitterId:"lab-hitter"});
  function freeze(value){
    if(value===null||typeof value!=="object")return value;
    return Object.freeze(Array.isArray(value)?value.map(freeze):
      Object.fromEntries(Object.entries(value).map(([k,v])=>[k,freeze(v)])));
  }
  function canonical(value){
    if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
    if(value!==null&&typeof value==="object")return "{"+Object.keys(value).sort()
      .map(k=>JSON.stringify(k)+":"+canonical(value[k])).join(",")+"}";
    if(typeof value==="number"&&!Number.isFinite(value)||value===undefined)throw Error("Invalid replay value");
    return JSON.stringify(value);
  }
  async function digest(value){
    const bytes=new TextEncoder().encode(canonical(value));
    const hash=await globalThis.crypto.subtle.digest("SHA-256",bytes);
    return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("");
  }
  function tags(source){
    const {seasonTag,gameTag,seed}=source;
    if(!seasonTag||!gameTag||!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error("Invalid replay tags");
    return {version,seasonTag,gameTag,seed};
  }
  // Stable opportunity and separate random streams. Role edits and choices
  // never shift the draws for the other side, even across a comparison.
  function draw(source,stream,index){
    if(!Number.isSafeInteger(index)||index<1)throw RangeError("Invalid draw number");
    const key=canonical({...tags(source),pitchNumber:source.pitchNumber,stream,index});
    let x=2166136261;
    for(let i=0;i<key.length;i++)x=Math.imul(x^key.charCodeAt(i),16777619);
    x=Math.imul(x^(x>>>16),0x7feb352d);
    x=Math.imul(x^(x>>>15),0x846ca68b);
    return (x^(x>>>16))>>>0;
  }
  function vary(source,family,index){
    if(!Object.hasOwn(lab.physics.presets,family))throw RangeError("Unknown pitch family");
    const shape=["bend","lift"].map(axis=>{
      const u=(draw(source,axis,index)+.5)/4294967296;
      return Math.sqrt(6)*(u<.5?Math.sqrt(2*u)-1:1-Math.sqrt(2*(1-u)));
    });
    return freeze({family,shape});
  }
  function pick(obj,keys){return Object.fromEntries(keys.map(k=>[k,obj[k]]));}
  function records(source,params,anchors,cue){
    const tag=tags(source), opportunity={...tag,pitchNumber:source.pitchNumber};
    // Strip per-delivery execution (including protective swings and
    // extension jitter) from game profiles. Edited roles still get new IDs.
    const profile=(role,settings)=>{
      const base=source[role]??null;
      const overrides=base?Object.fromEntries(Object.entries(settings)
        .filter(([k,v])=>v!==anchors.original[k])):settings;
      return {...tag,role,id:source[role+"Id"],base,overrides};
    };
    const pitcher=profile("pitcher",{pitcherHeight:params.pitcherHeight,
      rubberX:params.rubberX,extension:anchors.extensionAt72});
    const hitter=profile("hitter",pick(params,["height","hand","boxDepth","plateGap","batSpeed","angle","swingReferenceHeight"]));
    const delivery={...opportunity,...pick(params,["pitcherHeight","rubberX","extension","family","mph","plateX","plateZ","shape"])};
    const provenance=source.swung===false?"hypothetical-on-take":source.swung?"game-swing-copy":"lab";
    const swing={...opportunity,provenance,...pick(params,["height","hand","boxDepth","plateGap","batSpeed","angle",
      "swingReferenceHeight","aimX","aimZ","timing","depth"])};
    const evidence={...opportunity,cutoff:params.cutoff,noise:params.noise,sensorSeed:params.seed,cue};
    return freeze({pitcher,hitter,delivery,swing,evidence});
  }
  // Hold the exact delivery and observations, including continuous game
  // movement. Forecast settings, edits to the swing and reveal are not keys.
  function sampler(){
    let delivery,sensor,flight,cue;
    return params=>{
      const key=canonical(pick(params,["pitcherHeight","rubberX","extension","family","mph","plateX","plateZ","shape"]));
      const noise=canonical(pick(params,["seed","cutoff","noise"]));
      if(delivery!==key){
        flight=freeze(lab.physics.untilGround(lab.physics.pitch(params)));
        delivery=key;sensor=null;
      }
      if(sensor!==noise){
        cue=freeze(lab.perception.observe(flight,params));
        sensor=noise;
      }
      return {flight,cue};
    };
  }
  lab.matchup=Object.freeze({solo,freeze,digest,draw,vary,records,sampler});
})();
