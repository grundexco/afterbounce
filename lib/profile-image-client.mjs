import { profileImageMaxBytes } from "./profile-image.mjs";

// Encode a new, size-bounded image. The original and its metadata stay on device.
const formats = {
  avatar_image: {
    width: 384,
    height: 384,
    maxBytes: profileImageMaxBytes.avatar,
  },
  banner_image: {
    width: 1200,
    height: 400,
    maxBytes: profileImageMaxBytes.banner,
  },
};

function isRaster(header) {
  const view = new DataView(header);
  if (view.byteLength < 12) return false;
  return (
    view.getUint16(0) === 0xffd8 ||
    (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) ||
    (view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250)
  );
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error("This image couldn’t be opened. Choose another file."));
    image.src = url;
  });
}

function readDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () =>
      reject(new Error("This image couldn’t be read. Choose it again."));
    reader.readAsDataURL(blob);
  });
}

export async function prepareProfileImage(file, field) {
  const target = formats[field];
  if (!target) throw new Error("Choose a profile photo or banner.");
  if (file.size > 12 * 1024 * 1024)
    throw new Error("Choose an image smaller than 12 MB.");
  if (!isRaster(await file.slice(0, 12).arrayBuffer()))
    throw new Error("Choose a JPG, PNG or WebP image.");

  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const width = image.naturalWidth,
      height = image.naturalHeight;
    if (!width || !height || width * height > 64_000_000)
      throw new Error("Choose an image under 64 megapixels.");
    const ratio = target.width / target.height;
    const cropWidth = Math.min(width, height * ratio);
    const cropHeight = cropWidth / ratio;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(Math.min(target.width, cropWidth)));
    canvas.height = Math.max(1, Math.round(canvas.width / ratio));
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("This browser couldn’t prepare the image.");
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#f5f3ec";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      image,
      (width - cropWidth) / 2,
      (height - cropHeight) / 2,
      cropWidth,
      cropHeight,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    for (const quality of [0.86, 0.7, 0.5, 0.35]) {
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (blob?.type === "image/jpeg" && blob.size <= target.maxBytes)
        return readDataUrl(blob);
    }
    throw new Error("This image is too detailed to save. Try a smaller image.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
