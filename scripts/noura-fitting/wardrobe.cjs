const fs = require('node:fs')
const {buildSync}=require('esbuild')
const midnight=process.argv.includes('--midnight')
const oath=process.argv.includes('--oath')
const web=oath&&process.argv.includes('--web')
const asset='public/noura-oath.glb'
const model=fs.existsSync('build/noura-03-base.glb')?'build/noura-03-base.glb':asset
if(web&&model!==asset)fs.copyFileSync(model,asset)
const filename=oath?'blood-oath':midnight?'midnight':'wardrobe'
const font=web?'/dar-night/tifinagh.ttf':'data:font/ttf;base64,'+fs.readFileSync('public/dar-night/tifinagh.ttf').toString('base64')
const script=buildSync({
 entryPoints:['scripts/noura-fitting/wardrobe.js'],bundle:true,minify:true,write:false,supported:{'template-literal':false},
 define:{OATH:String(oath),MIDNIGHT:String(midnight),MODEL:JSON.stringify(web?'/noura-oath.glb':'data:model/gltf-binary;base64,'+fs.readFileSync(model).toString('base64'))}
}).outputFiles[0].text
fs.writeFileSync(web?'public/noura-oath.html':'build/Noura-'+filename+'.html',`<!doctype html><html lang="en">
<meta name="robots" content="noindex">
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Noura · ${oath?'The Blood Oath':'Kaftan'}</title>
<style>
*{box-sizing:border-box}body{margin:0;overflow:hidden;background:radial-gradient(ellipse at 50% 36%,#445461 0,#1a2b36 44%,#09111d 85%);color:#fbe9cb;font:14px system-ui}
header,nav,output{position:fixed;left:50%;transform:translateX(-50%);white-space:nowrap}
header{text-align:center;top:4%;pointer-events:none;font:24px Georgia;letter-spacing:.24em;text-shadow:0 1px 8px #000}
small{display:block;font:10px system-ui;letter-spacing:.22em;margin-top:6px;color:#e9c98d}
nav{bottom:4%;display:flex;flex-wrap:wrap;justify-content:center;gap:8px;width:100%}
div{display:flex;border:1px solid #eac89161;border-radius:30px;background:#0a131de6;padding:4px}
button{cursor:pointer;border:0;background:none;font:inherit;color:inherit;padding:9px 12px;border-radius:24px}
button:hover{background:#285159}button[aria-pressed=true]{background:#eed3a0;color:#172630}
main{position:fixed;inset:0;overflow:hidden;background:inherit}
output{top:50%}canvas{display:block;width:100%;height:100%;touch-action:none}
@media(max-width:700px){nav{width:min(380px,100%)}button{padding:8px clamp(4px,2vw,9px);font-size:clamp(12px,3.5vw,14px)}}
@media(max-height:510px){header{font-size:16px;top:3%}small{display:none}button{padding:6px 10px}nav{bottom:2%}}
@media(max-height:510px) and (min-aspect-ratio: 3/2){
  nav{left:auto;right:2%;width:auto;bottom:50%;transform:translateY(50%);align-items:center}
  nav div{flex-direction:column;border-radius:18px}
  nav button{font-size:13px;padding:7px 10px}
}
</style>
<main></main><header>NOURA<small>${oath?'THE BLOOD OATH':midnight?'MIDNIGHT KAFTAN':'KAFTAN · 01'}</small></header><output>Loading the model…</output>
<nav><div><button data-view>Full</button><button data-view>Details</button><button data-view>Side</button><button data-view>Back</button>${oath?'<button data-view>Chase</button>':''}<button id="spin">Rotate</button></div>
<div><button data-motion="idle">Still</button><button data-motion="walk">Walk</button><button data-motion="run">Run</button></div></nav>
<script>${script.replaceAll('/dar-night/tifinagh.ttf',font).replaceAll('</script','<\\/script')}</script></html>`)
