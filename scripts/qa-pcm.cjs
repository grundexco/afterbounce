// WAVE files can have metadata between the format and sample-data chunks.
function dataChunk(bytes) {
  for (let pos=12;pos+8<=bytes.length;) {
    const size=bytes.readUInt32LE(pos+4);
    if (bytes.toString("ascii",pos,pos+4)==="data" && pos+8+size<=bytes.length) return {offset:pos+8,size};
    pos+=8+size+(size%2);
  }
  throw new Error("Missing PCM data in the test recording.");
}
module.exports={dataChunk};
