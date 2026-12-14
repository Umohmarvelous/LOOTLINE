// KTX2 (Basis Universal) encoding for build tools. UASTC + zstd for colour and normals, mipmapped.
import sharp from "sharp";
import { encodeToKTX2 } from "ktx2-encoder";

const imageDecoder = async (buf) => {
  const { data, info } = await sharp(Buffer.from(buf)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};

/** @param {Buffer|Uint8Array} png  @param {{srgb?:boolean, normal?:boolean, rdo?:number}} o */
export async function toKTX2(png, o = {}) {
  const srgb = o.srgb ?? true;
  return encodeToKTX2(new Uint8Array(png), {
    isKTX2File: true, isUASTC: true, uastcLDRQualityLevel: 1, needSupercompression: true,
    enableRDO: true, rdoQualityLevel: o.rdo ?? (o.normal ? 0.75 : 1.25), generateMipmap: true,
    isNormalMap: !!o.normal, isPerceptual: srgb && !o.normal, isSetKTX2SRGBTransferFunc: srgb && !o.normal,
    imageDecoder,
  });
}
