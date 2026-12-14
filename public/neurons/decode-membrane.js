/** Losslessly expand one indexed membrane. Coordinates are signed integer grid units. */
window.decodeSomaTransport = function decodeSomaTransport(encoded) {
  let bytes;
  if (typeof Uint8Array.fromBase64 === "function") {
    bytes = Uint8Array.fromBase64(encoded);
  } else {
    const binary = atob(encoded);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const vertexCount = view.getUint16(0, true);
  const faceCount = view.getUint16(2, true);
  const flagCount = view.getUint32(4, true);
  const referenceLength = view.getUint32(8, true);
  const residualLength = view.getUint32(12, true);
  const flagStart = 16;
  const referenceStart = flagStart + Math.ceil(flagCount / 4);
  const residualStart = referenceStart + referenceLength;
  if (residualStart + residualLength !== bytes.length) throw Error("Invalid membrane length");
  const positions = new Int16Array(vertexCount * 3);
  const indices = new Uint16Array(faceCount * 3);
  let flagsRead = 0,
    verticesRead = 0,
    indicesWritten = 0;
  let refAt = referenceStart,
    deltaAt = residualStart;

  function readFlag() {
    if (flagsRead >= flagCount) throw Error("Truncated membrane topology");
    const i = flagsRead++;
    return (bytes[flagStart + (i >> 2)] >> ((i % 4) * 2)) & 3;
  }
  function readNumber(reference) {
    const end = reference ? residualStart : bytes.length;
    let at = reference ? refAt : deltaAt;
    let n = 0,
      shift = 0,
      next;
    do {
      if (at >= end || shift > 21) throw Error("Invalid membrane integer");
      next = bytes[at++];
      n |= (next & 127) << shift;
      shift += 7;
    } while (next & 128);
    if (reference) refAt = at;
    else deltaAt = at;
    return n;
  }
  function vertex(flag, a = -1, b = -1, opposite = -1) {
    if (flag === 1) {
      const index = verticesRead - 1 - readNumber(true);
      if (index < 0) throw Error("Invalid membrane reference");
      return index;
    }
    if (flag !== 2 || verticesRead >= vertexCount) throw Error("Invalid membrane vertex");
    const i = verticesRead++;
    for (let axis = 0; axis < 3; axis++) {
      const p =
        (a < 0 ? 0 : positions[a * 3 + axis]) +
        (b < 0 ? 0 : positions[b * 3 + axis]) -
        (opposite < 0 ? 0 : positions[opposite * 3 + axis]);
      const n = readNumber(false);
      positions[i * 3 + axis] = p + ((n >>> 1) ^ -(n & 1));
    }
    return i;
  }
  function face(a, b, c) {
    if (indicesWritten + 3 > indices.length) throw Error("Invalid membrane triangle count");
    indices[indicesWritten++] = a;
    indices[indicesWritten++] = b;
    indices[indicesWritten++] = c;
  }
  const work = [];
  while (flagsRead < flagCount) {
    const a = vertex(readFlag());
    const b = vertex(readFlag(), a);
    const c = vertex(readFlag(), b);
    face(a, b, c);
    work.push(c, a, b, a, b, c, b, c, a);
    while (work.length) {
      const from = work.pop(),
        to = work.pop(),
        previous = work.pop();
      const f = readFlag();
      if (f === 0) continue;
      const third = vertex(f, from, to, previous);
      face(from, to, third);
      work.push(from, to, third, to, third, from);
    }
  }
  if (
    indicesWritten !== indices.length ||
    verticesRead !== vertexCount ||
    refAt !== residualStart ||
    deltaAt !== bytes.length
  )
    throw Error("Incomplete membrane");
  return [positions, indices];
};
