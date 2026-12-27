const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { sampleProducts } = require('../database/seed');
const { getMappedProductImages } = require('../utils/productImages');

const imageDirectory = path.join(__dirname, '../public/images/products');
const manifestPath = path.join(imageDirectory, 'image-manifest.json');
const maxImageSize = 5 * 1024 * 1024;
const sourceHosts = new Set(['images.unsplash.com', 'upload.wikimedia.org']);

const getImageExtension = (contentType) => {
  const mimeType = contentType.split(';')[0].trim().toLowerCase();
  const extensions = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/avif': '.avif'
  };
  return extensions[mimeType];
};

const getImageSource = (url) => {
  const host = new URL(url).hostname;
  if (!sourceHosts.has(host)) {
    throw new Error(`Image host is not approved for download: ${host}`);
  }

  return host === 'images.unsplash.com'
    ? {
        source: 'Unsplash',
        license: 'Unsplash License',
        licenseUrl: 'https://unsplash.com/license',
        sourceUrl: url
      }
    : {
        source: 'Wikimedia Commons',
        creator: 'JaredMcKenzie',
        license: 'CC0 1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:A_spinning_reel_on_a_rod.jpg'
      };
};

const downloadImage = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) {
    throw new Error(`Image download failed (${response.status}): ${url}`);
  }

  const finalHost = new URL(response.url).hostname;
  if (!sourceHosts.has(finalHost)) {
    throw new Error(`Image redirected to an unapproved host: ${finalHost}`);
  }

  const extension = getImageExtension(response.headers.get('content-type') || '');
  if (!extension) {
    throw new Error(`Unsupported image content type for ${url}`);
  }

  const contentLength = Number(response.headers.get('content-length'));
  if (contentLength > maxImageSize) {
    throw new Error(`Image exceeds the 5 MB size limit: ${url}`);
  }

  const image = Buffer.from(await response.arrayBuffer());
  if (image.length === 0 || image.length > maxImageSize) {
    throw new Error(`Downloaded image has an invalid size: ${url}`);
  }

  const fileName = `product-${crypto.createHash('sha256').update(url).digest('hex').slice(0, 16)}${extension}`;
  await fs.writeFile(path.join(imageDirectory, fileName), image);
  return `/images/products/${fileName}`;
};

async function main() {
  await fs.mkdir(imageDirectory, { recursive: true });
  const downloadedImages = new Map();
  const categoryImages = new Map();
  const manifest = {};
  const missingProducts = [];
  const existingManifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  const products = sampleProducts.map((product) => ({
    name: product.name,
    category: product.category,
    images: getMappedProductImages(product.name)
  }));

  for (const image of Object.values(existingManifest)) {
    if (!image.sourceUrl || !image.path) {
      continue;
    }

    const localPath = path.join(imageDirectory, path.basename(image.path));
    try {
      const stats = await fs.stat(localPath);
      if (stats.isFile() && stats.size > 0) {
        downloadedImages.set(image.sourceUrl, image.path);
      }
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    }
  }

  for (const product of products) {
    const { name: productName, category, images: productImages } = product;
    const imageUrls = [...new Set([productImages.main, ...productImages.thumbnails].filter(Boolean))];
    let imageUrl;
    let localPath;
    const downloadErrors = [];

    for (const candidateUrl of imageUrls) {
      if (downloadedImages.has(candidateUrl)) {
        imageUrl = candidateUrl;
        localPath = downloadedImages.get(candidateUrl);
        break;
      }

      try {
        localPath = await downloadImage(candidateUrl);
        downloadedImages.set(candidateUrl, localPath);
        imageUrl = candidateUrl;
        console.log(`Downloaded ${downloadedImages.size} local image(s); mapped ${productName}`);
        break;
      } catch (error) {
        downloadErrors.push(error.message);
      }
    }

    if (!localPath || !imageUrl) {
      missingProducts.push({ productName, category, downloadErrors });
      console.warn(`No direct image worked for "${productName}"; will use a real image from its product category.`);
      continue;
    }

    const image = {
      path: localPath,
      ...getImageSource(imageUrl)
    };
    manifest[productName] = image;
    if (!categoryImages.has(category)) {
      categoryImages.set(category, []);
    }
    categoryImages.get(category).push({ productName, image });
  }

  for (const { productName, category, downloadErrors } of missingProducts) {
    const categoryCandidates = categoryImages.get(category);
    if (!categoryCandidates?.length) {
      throw new Error(`No downloadable product photo exists for "${productName}" (${category}): ${downloadErrors.join('; ')}`);
    }

    const categoryImage = categoryCandidates[0];
    manifest[productName] = {
      ...categoryImage.image,
      categoryFallbackFor: categoryImage.productName
    };
  }

  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Saved ${products.length} product mappings using ${downloadedImages.size} local images (${missingProducts.length} category fallbacks) to ${manifestPath}`);
}

main().catch((error) => {
  console.error('Product image download failed:', error);
  process.exitCode = 1;
});
