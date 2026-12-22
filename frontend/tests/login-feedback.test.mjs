import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Compile the actual TSX module without requiring a browser or another test framework.
const compiled = await build({entryPoints:[new URL('../src/LoginFeedback.tsx',import.meta.url).pathname],bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',packages:'external'});
const module = {exports:{}};
new Function('module','exports','require',compiled.outputFiles[0].text)(module,module.exports,createRequire(import.meta.url));
const {loginFormError,postAuth,LoginError}=module.exports;

test('invalid login fields return persistent Slovenian validation messages',()=>{
  const form=(input)=>({querySelector:()=>input});
  assert.equal(loginFormError(form({type:'email'})),'Vnesi veljaven e-naslov.');
  assert.equal(loginFormError(form({type:'password'})),'Vnesi geslo.');
  assert.match(loginFormError(form({name:'second_factor'})),/kodo/);
  assert.equal(loginFormError(form(null)),'');
});
test('the error alert is visible and accessible',()=>{
  const html=renderToStaticMarkup(createElement(LoginError,{message:'Napačen e-naslov ali geslo.'}));
  assert.match(html,/role="alert"/);
  assert.match(html,/Napačen e-naslov ali geslo\./);
  assert.match(html,/bg-red-50/);
  assert.equal(renderToStaticMarkup(createElement(LoginError,{message:''})),'');
});
test('authentication responses handle bad credentials, offline and gateway errors',async()=>{
  const original=globalThis.fetch;
  try{
    const body={email:'test@example.test',password:'incorrect',portal:'client'};
    globalThis.fetch=async()=>new Response(JSON.stringify({detail:'Napačen e-naslov ali geslo.'}),{status:401});
    await assert.rejects(postAuth('login',body),/Napačen e-naslov ali geslo/);
    globalThis.fetch=async()=>new Response('<html>Bad gateway</html>',{status:502});
    await assert.rejects(postAuth('login',body),/Prijava trenutno ni na voljo/);
    globalThis.fetch=async()=>new Response('',{status:429});
    await assert.rejects(postAuth('login',body),/Preveč poskusov/);
    globalThis.fetch=async()=>{throw new TypeError('Failed to fetch')};
    await assert.rejects(postAuth('login',body),/Povezava s strežnikom ni uspela/);
    globalThis.fetch=async(url,options)=>{
      assert.equal(url,'/api/auth/login');assert.deepEqual(JSON.parse(options.body),body);
      return new Response(JSON.stringify({second_factor:true}),{status:200});
    };
    assert.deepEqual(await postAuth('login',body),{second_factor:true});
  }finally{globalThis.fetch=original;}
});
