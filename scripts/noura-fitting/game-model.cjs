// Offline only. Run with meshoptimizer 1.1.1 on NODE_PATH.
// Uses the fitting GLB's interleaved bind data, preserving UV islands and
// retaining the original skin and textures. No runtime decoder on phones.
const fs = require("node:fs");
const { MeshoptSimplifier: opt } = require("meshoptimizer");
async function build() {
  await opt.ready;
  const src = fs.readFileSync("public/noura-oath.glb");
  const size = src.readUInt32LE(12);
  const doc = JSON.parse(src.toString("utf8", 20, 20 + size));
  const bin = src.subarray(28 + size);
  const views = doc.bufferViews;
  const { attributes, indices } = doc.meshes[0].primitives[0];
  const pos = doc.accessors[attributes.POSITION], idx = doc.accessors[indices];
  const vertices = views[pos.bufferView], faces = views[idx.bufferView];
  const stride = vertices.byteStride;
  if (stride !== 52 || pos.byteOffset || idx.componentType !== 5125 || faces.byteOffset !== vertices.byteLength)
    throw Error("Unexpected fitting mesh layout");
  const floats = new Float32Array(bin.buffer, bin.byteOffset + vertices.byteOffset, vertices.byteLength / 4);
  const input = new Uint32Array(bin.buffer, bin.byteOffset + faces.byteOffset, idx.count);
  const normals = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++)
    normals.set(floats.subarray(i*13+3, i*13+6), i*3);
  const [output, error] = opt.simplifyWithAttributes(
    input, floats, stride / 4, normals, 3, [.008,.008,.008], null, 54000*3, .004, ["Regularize"]
  );
  const [remap, count] = opt.compactMesh(output);
  const compact = Buffer.alloc(count * stride);
  for (let i=0; i<pos.count; i++) if(remap[i]<count)
    bin.copy(compact, remap[i]*stride, i*stride, (i+1)*stride);
  const end = faces.byteOffset + faces.byteLength;
  const data = Buffer.concat([compact, Buffer.from(output.buffer, output.byteOffset, output.byteLength), bin.subarray(end)]);
  for (const a of doc.accessors) if(a.bufferView===pos.bufferView) a.count=count;
  idx.count=output.length;
  vertices.byteLength=faces.byteOffset=compact.length;
  faces.byteLength=output.byteLength;
  for(const view of views) if(view.byteOffset>=end) view.byteOffset+=data.length-bin.length;
  doc.buffers[0].byteLength+=data.length-bin.length;
  const json=JSON.stringify(doc);
  const text=Buffer.from(json+" ".repeat((4-Buffer.byteLength(json)%4)%4));
  const head=Buffer.from(src.subarray(0,20)), chunk=Buffer.from(src.subarray(20+size,28+size));
  head.writeUInt32LE(28+text.length+data.length,8);
  head.writeUInt32LE(text.length,12);
  chunk.writeUInt32LE(data.length,0);
  fs.writeFileSync("public/dar-night/oath.glb",Buffer.concat([head,text,chunk,data]));
  console.log({triangles:output.length/3,count,error,bytes:data.length});
}
build();
