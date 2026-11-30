import OBR, {buildImage} from "https://esm.sh/@owlbear-rodeo/sdk@3";
import {CONDITIONS} from "./conditions.js?v=4";
const BASE="https://eltopen.github.io/ordem-conditions/",KEY="com.eltopen.ordem-conditions/condition";
const DEPS={"Agarrado":["Desprevenido","Imóvel"],"Atordoado":["Desprevenido"],"Cego":["Desprevenido","Lento"],"Enredado":["Lento","Vulnerável"],"Exausto":["Debilitado","Lento","Vulnerável"],"Fatigado":["Fraco","Vulnerável"],"Inconsciente":["Indefeso"],"Paralisado":["Imóvel","Indefeso"],"Petrificado":["Inconsciente"],"Indefeso":["Desprevenido"],"Surpreendido":["Desprevenido"]}, MANUAL=KEY+"/manual";
function expand(roots){const out=new Set();function visit(n){if(out.has(n))return;out.add(n);for(const d of DEPS[n]||[])visit(d)}for(const n of roots)visit(n);return out}
const byName=new Map(CONDITIONS.map(c=>[c.name,c]));
const $=id=>document.getElementById(id);
let tokens=[],items=[],chosen="",busy=false,sceneReady=false;
function status(message){$("status").textContent=message||""}
function isMark(item){return item?.metadata?.[KEY]&&byName.has(item.metadata[KEY])}
function getMarks(tokenId){return items.filter(item=>item.attachedTo===tokenId&&isMark(item))}
function currentToken(){return tokens.find(t=>t.id===chosen)}
function setBusy(value){busy=value;for(const id of ["tokens","selected","refresh","clear"])$(id).disabled=value;document.querySelectorAll(".toggle").forEach(b=>b.disabled=value)}
function text(tag,text,cls){const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n}
function showInfo(c){$("infoTitle").textContent=c.name;$("infoText").textContent=c.description;$("infoPanel").hidden=false;document.body.classList.add("show-info")}
function describe(c){const d=text("div",c.description,"description");return d}
function render(){
 const chosenToken=currentToken(),active=new Set(getMarks(chosen).map(item=>item.metadata[KEY]));
 const sel=$("tokens");const previous=sel.value;sel.replaceChildren();
 if(!tokens.length){const o=new Option(sceneReady?"Nenhum token de personagem":"Abra uma cena primeiro","");sel.add(o)}
 else for(const t of tokens){const o=new Option(t.name||"Token sem nome",t.id);sel.add(o)}
 sel.value=chosenToken?.id||"";
 const list=$("active");list.replaceChildren();
 if(!active.size){list.append(text("span","Nenhuma.","muted"))}
 else for(const c of CONDITIONS.filter(c=>active.has(c.name))){
  const chip=text("div",undefined,"chip");
  chip.append(text("span",c.name));
  chip.title=c.description;
  const info=text("button","ⓘ");info.type="button";info.title="Ver descrição";info.setAttribute("aria-label","Ver descrição de "+c.name);
  info.onclick=()=>showInfo(c);
  chip.append(info);list.append(chip);
 }
 $("clear").disabled=busy||!chosenToken||!active.size;
 const container=$("conditions");container.replaceChildren();const query=$("search").value.trim().toLocaleLowerCase("pt-BR");
 for(const c of CONDITIONS){
  if(query&&!c.name.toLocaleLowerCase("pt-BR").includes(query))continue;
  const row=text("div",undefined,"condition"+(active.has(c.name)?" is-active":""));
  const toggle=text("button",undefined,"toggle");toggle.type="button";toggle.disabled=busy||!chosenToken;toggle.title=c.description;toggle.setAttribute("aria-label",(active.has(c.name)?"Remover ":"Aplicar ")+c.name);
  toggle.append(text("span",undefined,"mark"),text("span",c.name));
  const manual=getMarks(chosen).some(m=>m.metadata[KEY]===c.name&&m.metadata[MANUAL]!==false); toggle.onclick=()=>void change(c.name,!manual); if(active.has(c.name)&&!manual){toggle.append(text("span","(automática)","muted"));toggle.title=c.description+" — Clique para aplicar também manualmente.";}
  const info=text("button","ⓘ","info");info.type="button";info.title="Ver descrição de "+c.name;info.setAttribute("aria-label","Ver descrição de "+c.name);
  const detail=describe(c);detail.id="detail-"+c.slug;detail.hidden=true;
  info.onclick=()=>showInfo(c);
  row.append(toggle,info);container.append(row);
 }
}
async function refresh(preferSelection=false){
 sceneReady=await OBR.scene.isReady();
 if(!sceneReady){tokens=[];items=[];chosen="";render();status("Abra uma cena no Owlbear.");return}
 items=await OBR.scene.items.getItems();
 tokens=items.filter(i=>i.type==="IMAGE"&&i.layer==="CHARACTER"&&!isMark(i));
 if(preferSelection){const selected=await OBR.player.getSelection();const target=tokens.find(t=>selected?.includes(t.id));if(target)chosen=target.id;}
 if(!tokens.some(t=>t.id===chosen))chosen=tokens[0]?.id||"";
 render();status(tokens.length?"":"Nenhum token na camada Personagem.");
}
function labelMetrics(c,dpi){
 const width=56+c.name.length*12;
 const desired=Math.max(90,Math.min(175,dpi*1.2));
 const imageDpi=width*dpi/desired;
 return {width,height:34,dpi:imageDpi,worldW:desired,worldH:34*dpi/imageDpi};
}
async function layout(tokenId){
 const marks=(await OBR.scene.items.getItems()).filter(i=>i.attachedTo===tokenId&&isMark(i)).sort((a,b)=>a.metadata[KEY].localeCompare(b.metadata[KEY],"pt-BR"));
 if(!marks.length)return;
 const bounds=await OBR.scene.items.getItemBounds([tokenId]);
 const dpi=await OBR.scene.grid.getDpi();
 const changes=new Map();
 marks.forEach((m,i)=>{
  const w=m.image.width*dpi/m.grid.dpi;
  const h=m.image.height*dpi/m.grid.dpi;
   const y=marks.slice(0,i+1).reduce((sum,b)=>sum+b.image.height*dpi/b.grid.dpi+3,0);
  changes.set(m.id,{x:(bounds.min.x+bounds.max.x-w)/2,y:bounds.min.y-8-y});
 });
 await OBR.scene.items.updateItems(marks,drafts=>{for(const m of drafts){const pos=changes.get(m.id);if(pos)m.position=pos}});
}
async function change(name,enabled){
 if(busy||!currentToken())return;
 setBusy(true);status("");
 try{
  const id=chosen;
  const all=await OBR.scene.items.getItems();
  const existing=all.filter(i=>i.attachedTo===id&&isMark(i));
  const roots=new Set(existing.filter(i=>i.metadata[MANUAL]!==false).map(i=>i.metadata[KEY]));
  if(enabled)roots.add(name);else roots.delete(name);
  const wanted=expand(roots);
  const remove=existing.filter(i=>!wanted.has(i.metadata[KEY]));
  if(remove.length)await OBR.scene.items.deleteItems(remove.map(i=>i.id));
  const retained=existing.filter(i=>wanted.has(i.metadata[KEY]));
  if(retained.length)await OBR.scene.items.updateItems(retained,drafts=>{for(const m of drafts)m.metadata[MANUAL]=roots.has(m.metadata[KEY])});
  const dpi=await OBR.scene.grid.getDpi(),tokenBounds=await OBR.scene.items.getItemBounds([id]);
  const added=[];
  for(const n of wanted){
    if(retained.some(i=>i.metadata[KEY]===n))continue;
    const c=byName.get(n),m=labelMetrics(c,dpi);
    added.push(buildImage({width:m.width,height:m.height,url:BASE+"marks/"+c.slug+".svg",mime:"image/svg+xml"},{dpi:m.dpi,offset:{x:0,y:0}})
      .name("Condição: "+n).description(c.description)
      .position({x:(tokenBounds.min.x+tokenBounds.max.x-m.worldW)/2,y:tokenBounds.min.y-m.worldH-8})
      .layer("ATTACHMENT").attachedTo(id).locked(true).disableHit(true)
      .metadata({[KEY]:n,[MANUAL]:roots.has(n)}).build());
  }
  if(added.length)await OBR.scene.items.addItems(added);
  await layout(id);await refresh();
 }catch(e){status("Erro ao atualizar condição: "+(e?.message||e))}
 finally{setBusy(false);render()}
}
async function clearAll(){
 if(busy||!currentToken())return;
 if(!confirm("Remover todas as condições deste token?"))return;
 setBusy(true);
 try{const all=await OBR.scene.items.getItems();const ids=all.filter(i=>i.attachedTo===chosen&&isMark(i)).map(i=>i.id);if(ids.length)await OBR.scene.items.deleteItems(ids);await refresh()}
 catch(e){status("Erro ao remover: "+(e?.message||e))}
 finally{setBusy(false);render()}
}
OBR.onReady(async()=>{
 try{
  if(await OBR.player.getRole()!=="GM"){document.body.replaceChildren(text("p","Extensão exclusiva do mestre (GM)."));return;}
  $("infoClose").onclick=()=>{$("infoPanel").hidden=true;document.body.classList.remove("show-info")};
  $("tokens").onchange=e=>{chosen=e.target.value;render()};
  $("selected").onclick=()=>void refresh(true).catch(e=>status(String(e)));
  $("refresh").onclick=()=>void refresh().catch(e=>status(String(e)));
  $("clear").onclick=()=>void clearAll();
  $("search").oninput=render;
  await refresh(true);
  if(new URLSearchParams(location.search).has('context')&&chosen)await layout(chosen);
  OBR.scene.onReadyChange(()=>void refresh().catch(e=>status(String(e))));
  OBR.scene.items.onChange(newItems=>{items=newItems;tokens=items.filter(i=>i.type==="IMAGE"&&i.layer==="CHARACTER"&&!isMark(i));if(!tokens.some(t=>t.id===chosen))chosen=tokens[0]?.id||"";render()});
 }catch(e){status("Erro de inicialização: "+(e?.message||e))}
});
