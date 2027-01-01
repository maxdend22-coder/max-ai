import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';
import type { OAuthClientProvider } from '@modelcontextprotocol/sdk/client/auth.js';
import { env } from '../config/env.js';
import { decryptUserIntegrationPayload, encryptUserIntegrationPayload, type EncryptedUserIntegrationPayload } from './secureConfig.js';
import { deleteRecord, getRecord, setRecord } from '../store.js';

const MCP_URL = 'https://api.imastudio.com/mcp';
const STATE_TTL = 10 * 60 * 1000;
type OAuthData = { clientInformation?: any; tokens?: any; codeVerifier?: string; discoveryState?: any; pendingState?: string; authorizationUrl?: string; canvasId?: string; connectedAt?: number };
type FreeModel = { id: string; name: string; price: 0; priceLabel: string };
type VideoProject = { projectId: string; uid: string; title: string; prompt: string; style: string; targetDurationSeconds: number; status: 'processing'|'completed'|'failed'; progress: number; provider: string; videoUrl?: string; externalUrl?: string; canvasId?: string; nodeId?: string; taskId?: string; resolution: string; createdAt: number; updatedAt: number; providerWarning?: string; errorMessage?: string; usageDebited?: boolean };

async function load(uid: string): Promise<OAuthData> {
  const record = await getRecord('imaIntegrations', uid);
  return record?.encryptedPayload
    ? decryptUserIntegrationPayload(uid, record.encryptedPayload as EncryptedUserIntegrationPayload) as OAuthData
    : {};
}
async function save(uid: string, data: OAuthData) {
  await setRecord('imaIntegrations', uid, { encryptedPayload: encryptUserIntegrationPayload(uid, data as Record<string, unknown>), updatedAt: Date.now() }, false);
}

class ImaProvider implements OAuthClientProvider {
  readonly redirectUrl = `${env.publicApiUrl.replace(/\/$/, '')}/api/integrations/ima/oauth/callback`;
  readonly clientMetadata = {
    client_name: 'Tavunor AI',
    client_uri: env.clientOrigin,
    redirect_uris: [this.redirectUrl],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
    application_type: 'web',
  };
  authorizationUrl = '';
  constructor(readonly uid: string) {}
  async clientInformation() { return (await load(this.uid)).clientInformation; }
  async saveClientInformation(value: any) { const d=await load(this.uid); await save(this.uid,{...d,clientInformation:value}); }
  async tokens() { return (await load(this.uid)).tokens; }
  async saveTokens(value: any) { const d=await load(this.uid); await save(this.uid,{...d,tokens:value,connectedAt:Date.now(),authorizationUrl:''}); }
  async state() {
    const state=randomUUID(), d=await load(this.uid);
    await save(this.uid,{...d,pendingState:state,authorizationUrl:''});
    await setRecord('imaOAuthStates',state,{uid:this.uid,expiresAt:Date.now()+STATE_TTL},false);
    return state;
  }
  async redirectToAuthorization(url: URL) {
    this.authorizationUrl=url.toString();
    const d=await load(this.uid); await save(this.uid,{...d,authorizationUrl:this.authorizationUrl});
  }
  async saveCodeVerifier(value:string) { const d=await load(this.uid); await save(this.uid,{...d,codeVerifier:value}); }
  async codeVerifier() { const v=(await load(this.uid)).codeVerifier; if(!v) throw new Error('IMA_OAUTH_VERIFIER_MISSING'); return v; }
  async saveDiscoveryState(value:any) { const d=await load(this.uid); await save(this.uid,{...d,discoveryState:value}); }
  async discoveryState() { return (await load(this.uid)).discoveryState; }
  async invalidateCredentials(scope:'all'|'client'|'tokens'|'verifier'|'discovery') {
    const d=await load(this.uid), next={...d};
    if(scope==='all'||scope==='client') delete next.clientInformation;
    if(scope==='all'||scope==='tokens') delete next.tokens;
    if(scope==='all'||scope==='verifier') delete next.codeVerifier;
    if(scope==='all'||scope==='discovery') delete next.discoveryState;
    await save(this.uid,next);
  }
  async data(){return load(this.uid);}
  async update(patch:Partial<OAuthData>){const d=await load(this.uid);await save(this.uid,{...d,...patch});}
}

async function openIma(uid:string, provider=new ImaProvider(uid)) {
  const client=new Client({name:'tavunor-ai',version:'1.0.0'});
  const transport=new StreamableHTTPClientTransport(new URL(MCP_URL),{authProvider:provider});
  return {client,transport,provider};
}
async function findTool(client:Client,suffix:string) {
  const listed=await client.listTools();
  const tool=(listed.tools||[]).find((t:any)=>t.name===suffix||t.name.endsWith('_'+suffix)||t.name.endsWith(suffix));
  if(!tool) throw new Error('IMA_TOOL_NOT_AVAILABLE:'+suffix);
  return tool;
}
function argsFor(tool:any,values:Record<string,unknown>) {
  const props=tool.inputSchema?.properties||{}, args:Record<string,unknown>={};
  for(const key of Object.keys(props)){
    const k=key.toLowerCase();
    if(k==='kind'||k==='media_kind'||k==='media_type') args[key]=values.kind??'video';
    else if(k==='type'&&values.kind) args[key]=values.kind;
    else if(k==='model'||k==='model_id'||k==='modelid') args[key]=values.model;
    else if(k.includes('prompt')||k==='description'||k==='text') args[key]=values.prompt;
    else if(k==='canvas_id'||k==='canvasid') args[key]=values.canvasId;
    else if(k==='node_id'||k==='nodeid') args[key]=values.nodeId;
    else if(k==='node_ids'||k==='nodeids') args[key]=values.nodeIds??(values.nodeId?[values.nodeId]:[]);
    else if(k==='task_id'||k==='taskid'||k==='generation_id') args[key]=values.taskId;
    else if(k.includes('aspect')) args[key]=values.aspectRatio??'16:9';
    else if(k.includes('duration')||k==='seconds') args[key]=values.duration??5;
    else if(k==='references'||k==='reference_ids') args[key]=values.references??[];
    else if(k==='wait_seconds'||k==='waitseconds') args[key]=values.waitSeconds??3;
    else if(k==='max_points'||k==='maxpoints') args[key]=0;
    else if(k==='title'||k==='name'||k==='canvas_name') args[key]=values.title??'Tavunor AI • Vídeos';
  }
  for(const required of tool.inputSchema?.required||[]) if(!(required in args)&&props[required]?.default!==undefined) args[required]=props[required].default;
  return Object.fromEntries(Object.entries(args).filter(([,v])=>v!==undefined));
}
async function callTool(client:Client,suffix:string,values:Record<string,unknown>={}) {
  const tool=await findTool(client,suffix);
  const result:any=await client.callTool({name:tool.name,arguments:argsFor(tool,values)});
  if(result.isError) throw new Error((result.content||[]).map((p:any)=>p.text||'').join(' ').trim()||'IMA_TOOL_FAILED:'+suffix);
  return result;
}
function dataOf(value:any):any {
  if(value?.structuredContent&&typeof value.structuredContent==='object') return value.structuredContent;
  for(const part of value?.content||[]) if(typeof part.text==='string'){
    const text=part.text.trim(); try{return JSON.parse(text);}catch{}
    const start=text.search(/[\[{]/); if(start>=0){try{return JSON.parse(text.slice(start));}catch{}}
  }
  return value;
}
function visit(value:any,fn:(o:Record<string,any>)=>void,depth=0){
  if(depth>12||value==null) return;
  if(Array.isArray(value)){for(const x of value)visit(x,fn,depth+1);return;}
  if(typeof value!=='object')return;
  fn(value);for(const x of Object.values(value))visit(x,fn,depth+1);
}
function freePrice(v:any):boolean{
  if(typeof v==='number')return Number.isFinite(v)&&v===0;
  if(typeof v==='string'){const x=v.trim().toLowerCase();return x==='free'||x==='gratis'||x==='0'||/^0(?:\.0+)?\s*(credits?|points?|créditos?|pontos?)?$/.test(x);}
  if(v&&typeof v==='object'){const x=v.points??v.credits??v.amount??v.value;return x!==undefined&&freePrice(x);}
  return false;
}
function freeModels(result:any):FreeModel[]{
  const out:FreeModel[]=[],seen=new Set<string>();
  visit(dataOf(result),(o)=>{
    const id=o.model_id??o.modelId??o.slug??o.id??(typeof o.model==='string'?o.model:undefined);
    const price=o.points??o.credits??o.credit_cost??o.creditCost??o.price_points??o.pricePoints??o.price??o.cost;
    if(typeof id!=='string'||!id.trim()||price===undefined||!freePrice(price)||seen.has(id))return;
    seen.add(id);out.push({id,name:String(o.display_name??o.displayName??o.name??id),price:0,priceLabel:'0 créditos'});
  });
  return out;
}
function findString(value:any,keys:string[]):string|undefined{let found:string|undefined;visit(value,o=>{if(found)return;for(const k of keys){if(typeof o[k]==='string'&&o[k].trim()){found=o[k].trim();return;}}});return found;}
function findVideoUrl(value:any):string|undefined{return findStringByUrl(value,['video_url','videoUrl','download_url','downloadUrl','asset_url','assetUrl','file_url','fileUrl','media_url','mediaUrl','output_url','outputUrl','generated_video_url','generatedVideoUrl']);}
function findStringByUrl(value:any,keys:string[]):string|undefined{let found:string|undefined;visit(value,o=>{if(found)return;for(const k of keys)if(typeof o[k]==='string'&&/^https:\/\//i.test(o[k])){found=o[k];return;}});return found;}
function statusOf(value:any){return (findString(value,['status','state','task_status','taskStatus'])||'').toLowerCase();}
function idOf(value:any){return findString(value,['node_id','nodeId','task_id','taskId','generation_id','generationId','id']);}
function progressOf(value:any){let found=15;visit(value,o=>{const x=o.progress??o.progress_percent??o.progressPercent;if(typeof x==='number'&&Number.isFinite(x))found=Math.max(0,Math.min(100,x));});return found;}

export async function getImaConnectionStatus(uid:string){
  const d=await load(uid);
  if(!d.tokens?.access_token)return {connected:false,freeVideoModels:[],billing:'zero-cost-only' as const};
  const {client,transport}=await openIma(uid);
  try{await client.connect(transport);const result=await callTool(client,'media_models_list',{kind:'video'});return {connected:true,freeVideoModels:freeModels(result),billing:'zero-cost-only' as const,canvasReady:Boolean(d.canvasId)};}
  finally{await client.close().catch(()=>undefined);}
}
export async function beginImaOAuth(uid:string){
  const provider=new ImaProvider(uid),{client,transport}=await openIma(uid,provider);
  try{await client.connect(transport);return {connected:true,authorizationUrl:''};}
  catch(error){const d=await provider.data(),url=provider.authorizationUrl||d.authorizationUrl;if(url)return {connected:false,authorizationUrl:url};if(error instanceof UnauthorizedError)throw new Error('O IMA exigiu autenticação, mas não forneceu um endereço OAuth.');throw error;}
  finally{await client.close().catch(()=>undefined);}
}
export async function finishImaOAuth(state:string,code:string,issuer?:string){
  const s=await getRecord('imaOAuthStates',state);
  if(!s?.uid||Number(s.expiresAt||0)<Date.now()){if(s)await deleteRecord('imaOAuthStates',state);throw new Error('Vínculo OAuth expirado. Conecte novamente.');}
  const uid=String(s.uid),provider=new ImaProvider(uid),d=await provider.data();
  if(d.pendingState!==state)throw new Error('Estado OAuth inválido para esta conta.');
  const discovery=await provider.discoveryState();
  if(issuer&&discovery?.authorizationServerUrl){const a=new URL(String(discovery.authorizationServerUrl)).href.replace(/\/$/,''),b=new URL(issuer).href.replace(/\/$/,'');if(a!==b)throw new Error('Provedor OAuth inesperado.');}
  const {client,transport}=await openIma(uid,provider);
  try{await transport.finishAuth(code);await client.connect(transport);const tools=await client.listTools();if(!(tools.tools||[]).some((t:any)=>t.name.endsWith('media_models_list')))throw new Error('IMA não disponibilizou ferramenta de modelos.');await provider.update({connectedAt:Date.now(),pendingState:'',authorizationUrl:''});await deleteRecord('imaOAuthStates',state);return {uid,connected:true};}
  finally{await client.close().catch(()=>undefined);}
}
export async function disconnectIma(uid:string){await deleteRecord('imaIntegrations',uid);return {connected:false};}

async function ensureCanvas(client:Client,provider:ImaProvider){
  const d=await provider.data();if(d.canvasId)return d.canvasId;
  const created=await callTool(client,'canvas_create',{title:'Tavunor AI • Vídeos'});
  const canvasId=findString(dataOf(created),['canvas_id','canvasId'])||idOf(dataOf(created));
  if(!canvasId)throw new Error('IMA não retornou o identificador do canvas.');
  await provider.update({canvasId});return canvasId;
}
export async function createImaVideoProject(uid:string,input:{title?:string;prompt:string;style?:string;duration?:number;aspectRatio?:string;modelId?:string}):Promise<VideoProject>{
  const prompt=String(input.prompt||'').trim().slice(0,8000);
  if(prompt.length<8)throw Object.assign(new Error('Descreva o vídeo com pelo menos 8 caracteres.'),{status:400});
  const {client,transport,provider}=await openIma(uid);
  try{
    await client.connect(transport);
    const models=freeModels(await callTool(client,'media_models_list',{kind:'video'}));
    if(!models.length)throw Object.assign(new Error('Sua conta IMA não apresentou modelo de vídeo com preço explicitamente igual a zero. A Tavunor bloqueou a geração para não consumir créditos.'),{status:409,code:'IMA_NO_FREE_VIDEO_MODEL'});
    const model=models.find(x=>x.id===input.modelId)||models[0];
    const canvasId=await ensureCanvas(client,provider);
    const tool=await findTool(client,'media_generate');
    const args=argsFor(tool,{kind:'video',model:model.id,prompt,title:String(input.title||'Meu vídeo').slice(0,100),canvasId,duration:Math.min(15,Math.max(1,Math.floor(Number(input.duration)||5))),aspectRatio:input.aspectRatio||'16:9',references:[]});
    const result:any=await client.callTool({name:tool.name,arguments:args});
    if(result.isError)throw Object.assign(new Error((result.content||[]).map((p:any)=>p.text||'').join(' ').slice(0,600)||'IMA recusou a solicitação.'),{status:502,code:'IMA_VIDEO_FAILED'});
    const parsed=dataOf(result),nodeId=idOf(parsed),videoUrl=findVideoUrl(parsed);
    if(!nodeId&&!videoUrl){const raw=(result.content||[]).map((p:any)=>p.text||'').join(' ');if(/point|credit|price|custo|crédito|ponto/i.test(raw))throw Object.assign(new Error('IMA pediu créditos. A Tavunor não autorizou o gasto e interrompeu o pedido.'),{status:402,code:'IMA_PAID_BLOCKED'});throw Object.assign(new Error('IMA não retornou identificador de tarefa reconhecível.'),{status:502,code:'IMA_TASK_NOT_FOUND'});}
    const now=Date.now(),project:VideoProject={projectId:randomUUID(),uid,title:String(input.title||'Meu vídeo').trim().slice(0,100)||'Meu vídeo',prompt,style:String(input.style||'cinematic').slice(0,40),targetDurationSeconds:Math.min(15,Math.max(1,Math.floor(Number(input.duration)||5))),status:videoUrl?'completed':'processing',progress:videoUrl?100:10,provider:'IMA Studio • MCP',videoUrl,externalUrl:findString(parsed,['canvas_url','canvasUrl','share_url','shareUrl']),canvasId,nodeId,taskId:nodeId,resolution:'Conforme modelo IMA',createdAt:now,updatedAt:now,providerWarning:videoUrl?'':'Vídeo sendo processado pela IMA.'};
    await setRecord('videoProjects',project.projectId,project as any,false);return project;
  }finally{await client.close().catch(()=>undefined);}
}
export async function refreshImaVideoProject(uid:string,projectId:string):Promise<VideoProject|null>{
  const stored=await getRecord('videoProjects',projectId);
  if(!stored||stored.uid!==uid||stored.provider!=='IMA Studio • MCP')return null;
  if(stored.status==='completed'||stored.status==='failed')return stored as VideoProject;
  const {client,transport}=await openIma(uid);
  try{
    await client.connect(transport);
    const result=await callTool(client,'media_task_status',{canvasId:stored.canvasId,nodeId:stored.nodeId,taskId:stored.taskId,waitSeconds:3});
    const data=dataOf(result);
    const status=statusOf(data);
    const doneFromStatus=['completed','complete','succeeded','success','done','finished'].includes(status);
    let videoUrl=findVideoUrl(data);
    let externalUrl=findString(data,['canvas_url','canvasUrl','share_url','shareUrl'])||stored.externalUrl;
    const failed=['failed','error','cancelled','canceled'].includes(status);
    const done=Boolean(videoUrl)||doneFromStatus;

    // IMA documents canvas_read as the way to retrieve full media URLs from a finished node.
    // This reads only the node owned by this customer; failure to read its preview does not fail the job.
    if(done&&!videoUrl&&stored.canvasId&&stored.nodeId){
      try{
        const canvasResult=await callTool(client,'canvas_read',{canvasId:stored.canvasId,nodeIds:[stored.nodeId]});
        const canvasData=dataOf(canvasResult);
        videoUrl=findVideoUrl(canvasData);
        externalUrl=findString(canvasData,['canvas_url','canvasUrl','share_url','shareUrl'])||externalUrl;
      }catch{
        // Keep the completed job even if IMA does not expose a direct media URL.
      }
    }
    const updated:VideoProject={...(stored as VideoProject),status:done?'completed':failed?'failed':'processing',progress:done?100:failed?0:progressOf(data),videoUrl:videoUrl||stored.videoUrl,externalUrl,updatedAt:Date.now(),providerWarning:done&&!videoUrl?'IMA concluiu e salvou no canvas, mas não retornou URL direta do arquivo. Abra o Canvas do IMA para baixar.':failed?'IMA informou que a geração não foi concluída.':'Vídeo em processamento pela IMA.',errorMessage:failed?'A geração foi interrompida no IMA.':''};
    await setRecord('videoProjects',projectId,updated as any,true);return updated;
  }finally{await client.close().catch(()=>undefined);}
}
export async function getImaProject(uid:string,projectId:string){const p=await getRecord('videoProjects',projectId);return p&&p.uid===uid&&p.provider==='IMA Studio • MCP'?p:null;}
