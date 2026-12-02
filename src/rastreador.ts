/**
 * Rastreador de visitas (mesmo protocolo de `js/site.js` + `api/t.js` do site do Bruno, mais o campo `site`).
 * Sem cookies; sessão só na aba (sessionStorage). Corpo `text/plain` para não gerar preflight de CORS.
 * Campos: s (sessão), u (caminho), r (origem do referrer), us/um/uc (UTM), e/v (evento/valor), site (slug).
 */
export function scriptRastreador(siteSlug: string, endpoint = 'https://brunofaria.com/api/t'): string {
  const slug = JSON.stringify(String(siteSlug)).replace(/</g, '\\u003c');
  const url = JSON.stringify(endpoint).replace(/</g, '\\u003c');
  return (
    `(function(){var h=location.hostname;if(/^(localhost|127\\.)/.test(h))return;var s;` +
    `try{s=sessionStorage.getItem("bf_s");if(!s){s=Math.random().toString(36).slice(2)+Date.now().toString(36);sessionStorage.setItem("bf_s",s)}}` +
    `catch(e){s=Math.random().toString(36).slice(2)+Date.now().toString(36)}` +
    `function t(e,v){try{var q=new URLSearchParams(location.search),p={s:s,u:location.pathname,site:${slug}};` +
    `if(e){p.e=e;if(v!=null)p.v=String(v)}else{try{p.r=document.referrer?new URL(document.referrer).origin:null}catch(x){p.r=null}p.us=q.get("utm_source");p.um=q.get("utm_medium");p.uc=q.get("utm_campaign")}` +
    `var d=JSON.stringify(p);if(navigator.sendBeacon)navigator.sendBeacon(${url},new Blob([d],{type:"text/plain"}));` +
    `else fetch(${url},{method:"POST",body:d,headers:{"Content-Type":"text/plain"},keepalive:true})}catch(x){}}` +
    `t();document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a");if(a&&/wa\\.me\\//.test(a.getAttribute("href")||""))t("whatsapp_click",location.pathname)},true)})();`
  );
}
