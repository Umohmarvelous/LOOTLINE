// KTX2 (Basis Universal) encoding for build tools. UASTC + zstd for colour and normals, mipmapped.
import sharp from "sharp";
import { encodeToKTX2 } from "ktx2-encoder";

const imageDecoder = async (buf) => {
  const { data, info } = await sharp(Buffer.from(buf)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};

/** @param {Buffer|Uint8Array} png  @param {{srgb?:boolean, normal?:boolean, rdo?:number, etc1s?:number}} o
 *  etc1s: ETC1S/BasisLZ at this quality (1–255) instead of UASTC: about a fifth of the size, for colour detail tiles. */
export async function toKTX2(png, o = {}) {
  const srgb = o.srgb ?? true;
  if (o.etc1s) {
    return encodeToKTX2(new Uint8Array(png), {
      isKTX2File: true, isUASTC: false, qualityLevel: o.etc1s, compressionLevel: 4, generateMipmap: true,
      isPerceptual: srgb, isSetKTX2SRGBTransferFunc: srgb, imageDecoder,
    });
  }
  return encodeToKTX2(new Uint8Array(png), {
    isKTX2File: true, isUASTC: true, uastcLDRQualityLevel: 1, needSupercompression: true,
    enableRDO: true, rdoQualityLevel: o.rdo ?? (o.normal ? 0.75 : 1.25), generateMipmap: true,
    isNormalMap: !!o.normal, isPerceptual: srgb && !o.normal, isSetKTX2SRGBTransferFunc: srgb && !o.normal,
    imageDecoder,
  });
}
