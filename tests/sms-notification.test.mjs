import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { formatNotification, classifyTraffic, formatTimeToronto, cleanPath } from '../src/lib/sms-display.ts';
const sms = [];
globalThis.__smsTest = sms;
// All actual outbound Twilio calls are intercepted. No production credentials or network.
registerHooks({ resolve(specifier, ctx, next) {
  if (specifier === 'twilio') return {shortCircuit:true,url:'data:text/javascript,export default function(){return {messages:{create:async x=>{globalThis.__smsTest.push(x);return {sid:"mock"}}}}}'};
  try {return next(specifier,ctx)} catch(e) {
    if (specifier.startsWith('.') && !specifier.endsWith('.ts') && e.code==='ERR_MODULE_NOT_FOUND') return next(specifier+'.ts',ctx);
    throw e;
  }
}});
const base = {eventLabel:'Visite du site',pagePath:'/services/meubles-tissu/?gad_source=1&gad_campaignid=23910181088&gclid=PRIVATE_CLICK_ID',serviceName:'Page',pageTitle:'Page',deviceType:'mobile',visitCount:1,city:'Montréal',time:'20 h 03'};
test('screenshot sample: ad, real page, campaign, no tracking codes', ()=>{
 const out = formatNotification(base);
 assert.match(out,/Page : Nettoyage de divans, sofas et fauteuils/);
 assert.match(out,/Source : Google Ads/);
 assert.match(out,/Campagne : Nettoyage Meubles/);
 assert.match(out,/Appareil : Mobile/);
 assert.match(out,/Visite estimée : 1re visite/);
 assert.doesNotMatch(out,/PRIVATE_CLICK_ID|gad_|gclid|23910181088|Chemin/);
});
test('organic, direct, unknown Google, unknown campaign, Meta organic and paid',()=>{
 assert.equal(classifyTraffic({referrer:'https://www.google.ca/'}).source,'Google organique (probable)');
 assert.equal(classifyTraffic({utmSource:'google',utmMedium:'organic'}).source,'Google organique (probable)');
 assert.equal(classifyTraffic({}).source,'Direct / origine inconnue');
 assert.equal(classifyTraffic({utmSource:'google'}).source,'Google (origine non précisée)');
 assert.equal(classifyTraffic({pagePath:'/contact/?wbraid=abc'}).source,'Google Ads');
 assert.equal(classifyTraffic({googleAds:true,googleCampaignId:'987654321'}).campaign,'Non identifiée');
 assert.equal(classifyTraffic({utmSource:'google',utmMedium:'cpc'}).source,'Google Ads');
 assert.equal(classifyTraffic({fbclid:'f'}).source,'Meta (origine non précisée)');
 assert.equal(classifyTraffic({utmSource:'facebook',utmMedium:'paid_social'}).source,'Meta Ads');
 assert.equal(classifyTraffic({referrer:'https://notgoogle.com/?x=google.ca'}).source,'Autre site référent');
});
test('different current page, iPad, known previous visit, Montreal time',()=>{
 const out=formatNotification({...base,pagePath:'/contact',entryPath:'/services/meubles-tissu/',deviceType:'ipad',visitCount:3,googleAds:true,googleCampaignId:'23910181088'});
 assert.match(out,/Page : Contact/); assert.match(out,/Page d’entrée : Nettoyage de divans/);
 assert.match(out,/Appareil : iPad/);assert.match(out,/3e visite/);
 assert.equal(formatTimeToronto(new Date('2026-12-29T01:03:00Z')),'20 h 03');
 assert.equal(cleanPath('/foo?q=private#x'),'/foo');
 assert.match(formatNotification({...base,visitCount:undefined,deviceType:'tablet'}),/Appareil : Tablette\nVisite estimée : Inconnue/);
});
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}}
test('browser retains Google Ads and original entry across interior navigation, identifies iPad and tablet',async()=>{
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)',maxTouchPoints:5}});
 globalThis.location={search:'?gad_source=1&gad_campaignid=23910181088&gclid=PRIVATE',pathname:'/services/meubles-tissu/',hostname:'groupenettoyageempire.com'};
 globalThis.document={title:'Page',referrer:'https://www.google.ca/',querySelector:()=>null};
 globalThis.sessionStorage=storage();globalThis.localStorage=storage();
 const c=await import('../src/scripts/sms-client-context.ts');
 c.captureSmsTrafficParams();
 assert.equal(c.getSmsDeviceType(),'ipad');
 navigator.userAgent='Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Mobile';
 assert.equal(c.getSmsDeviceType(),'mobile');
 navigator.userAgent='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)';
 assert.equal(c.trafficFieldsForPayload().googleAds,true);
 assert.equal(c.trafficFieldsForPayload().googleCampaignId,'23910181088');
 assert.equal(c.trafficFieldsForPayload().entryPath,'/services/meubles-tissu/');
 assert.doesNotMatch(JSON.stringify(c.trafficFieldsForPayload()),/PRIVATE/);
 location.search='';location.pathname='/contact';document.referrer='https://groupenettoyageempire.com/services/meubles-tissu/';
 c.captureSmsTrafficParams();
 const fields=c.trafficFieldsForPayload();
 assert.equal(fields.googleAds,true);
 assert.equal(fields.entryPath,'/services/meubles-tissu/');
 assert.equal(classifyTraffic(fields).source,'Google Ads');
 navigator.userAgent='Mozilla/5.0 (Linux; Android 12; Tablet)';navigator.maxTouchPoints=0;
 assert.equal(c.getSmsDeviceType(),'tablet');
 navigator.userAgent='Mozilla/5.0 (Linux; Android 12; Mobile)';assert.equal(c.getSmsDeviceType(),'mobile');
 navigator.userAgent='Mozilla/5.0 (X11; Linux x86_64)';assert.equal(c.getSmsDeviceType(),'desktop');
 // A new paid or tagged entry must replace old attribution, not inherit it.
 location.search='?utm_source=google&utm_medium=organic'; location.pathname='/services/matelas';
 document.referrer='https://www.google.ca/';
 c.captureSmsTrafficParams();
 assert.equal(c.trafficFieldsForPayload().googleAds,false);
 assert.equal(c.trafficFieldsForPayload().utmMedium,'organic');
 assert.equal(classifyTraffic(c.trafficFieldsForPayload()).source,'Google organique (probable)');
 location.search='?utm_source=google&utm_medium=cpc&gad_campaignid=23910181088';
 c.captureSmsTrafficParams();
 assert.equal(c.trafficFieldsForPayload().utmMedium,'cpc');
 assert.equal(classifyTraffic(c.trafficFieldsForPayload()).source,'Google Ads');
});
test('real backend entry points, with stubbed delivery and no network',async()=>{
 process.env.TWILIO_ACCOUNT_SID='test';process.env.TWILIO_AUTH_TOKEN='test';process.env.TWILIO_PHONE_NUMBER='+10000000000';process.env.TO_PHONE_NUMBER='+10000000001';process.env.VIDEO_INTENT_DRY_RUN='false';
 globalThis.fetch=()=>{throw Error('Network forbidden during tests')};
 const track=(await import('../netlify/functions/track-visit.ts')).default;
 const video=(await import('../netlify/functions/video-intent-alert.ts')).default;
 const headers={'content-type':'application/json','user-agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0','x-nf-client-connection-ip':'127.0.0.1','x-nf-geo-country':'CA','x-nf-geo-region':'Québec','x-nf-geo-city':'Montréal'};
 const req=(path,payload,extra={})=>new Request('https://example.test/'+path,{method:'POST',headers:{...headers,...extra},body:JSON.stringify(payload)});
 const p={event:'page_enter',pagePath:base.pagePath,pageTitle:'Page',serviceName:'',visitorId:'test-page-01',humanPageView:true,dwellSeconds:6,deviceType:'ipad',visitCount:2};
 const first=await track(req('track',p)); assert.equal(first.status,200);assert.equal(sms.length,1);
 assert.match(sms[0].body,/Campagne : Nettoyage Meubles/);assert.match(sms[0].body,/2e visite/);assert.match(sms[0].body,/Appareil : iPad/);assert.doesNotMatch(sms[0].body,/SECRET|PRIVATE|gclid|Chemin/);
 await track(req('track',{...p,pagePath:'/services/meubles-tissu/?gclid=Different'}));assert.equal(sms.length,1,'same page dedup survives query change');
 await track(req('track',{...p,visitorId:'test-bot'},{'user-agent':'Googlebot'}));assert.equal(sms.length,1,'bot remains blocked');
 const click=await video(req('video',{eventType:'service_video_play_clicked',pagePath:'/services/meubles-tissu/?gad_campaignid=23910181088&gclid=PRIVATE',pageTitle:'Page',videoTitle:'Nettoyage de sofas tachés à Saint-Bruno-de-Montarville',youtubeId:'abc123',visitorId:'test-video-01',visitCount:3,deviceType:'tablet',timestamp:'2026-12-29T01:03:00Z',lastKnownCity:'Montréal'}));
 assert.equal(click.status,200);assert.equal(sms.length,2);assert.match(sms[1].body,/Clic vidéo/);assert.match(sms[1].body,/Google Ads/);assert.match(sms[1].body,/Nettoyage Meubles/);assert.match(sms[1].body,/Tablette/);assert.match(sms[1].body,/20 h 03/);assert.doesNotMatch(sms[1].body,/PRIVATE|gclid/);
});
