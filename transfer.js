// Vesperythe • mobile sender. No subscription or QR fragment in relay URLs.
(() => {
  'use strict';
  const base = 'https://ppng.io/';
  const encode = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const utf8 = new TextEncoder();
  async function session(fragment) {
    const m = /^1\.(\d{10})\.([a-zA-Z0-9_-]{43})$/.exec(fragment);
    if (!m || !globalThis.crypto?.subtle) throw Error('qr');
    const expires = Number(m[1]) * 1000;
    if (expires <= Date.now() || expires > Date.now() + 180000) throw Error('expired');
    const secret = Uint8Array.from(atob(m[2].replace(/-/g,'+').replace(/_/g,'/')+'='), c => c.charCodeAt(0));
    if (encode(secret) !== m[2]) throw Error('qr');
    const key = await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt']);
    secret.fill(0);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',utf8.encode(fragment)));
    return {key,expires,channel:'vpy-'+encode(digest)};
  }
  async function seal(s,text) {
    text = text.trim();
    if (!text || text.includes('\0') || text.length > 524288) throw Error('text');
    const data = utf8.encode(text);
    if (data.length > 524288) throw Error('text');
    if (Date.now() >= s.expires) throw Error('expired');
    const receipt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plain = new Uint8Array(data.length + receipt.length);
    plain.set(receipt); plain.set(data,16); data.fill(0);
    try {
      const sealed = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8.encode(s.channel),tagLength:128}, s.key, plain);
      const frame = new Uint8Array(12 + sealed.byteLength);
      frame.set(iv); frame.set(new Uint8Array(sealed),12);
      return {frame,receipt};
    } finally { plain.fill(0); }
  }
  async function confirmed(response,receipt) {
    if (response.status !== 200 || !response.body) return false;
    const reader = response.body.getReader();
    let offset = 0;
    try {
      for (;;) {
        const {value,done} = await reader.read();
        if (done) return offset === receipt.length;
        if (offset+value.length > receipt.length) return false;
        for (const byte of value) if (receipt[offset++] !== byte) return false;
      }
    } finally { reader.cancel().catch(()=>{}); }
  }
  async function send(s,text,signal) {
    const {frame,receipt} = await seal(s,text);
    const opts = {signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'};
    const ack = fetch(base+s.channel+'-ok',opts).then(r=>confirmed(r,receipt)).catch(()=>false);
    const response = await fetch(base+s.channel,{...opts,method:'POST',body:frame});
    if (response.status !== 200) throw Error('relay');
    if (!await ack) throw Error('receipt');
    response.body?.cancel().catch(()=>{});
  }
  globalThis.VesperPhone = Object.freeze({session,seal,send});
})();
