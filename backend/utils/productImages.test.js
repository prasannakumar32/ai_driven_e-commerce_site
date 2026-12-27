const assert = require('node:assert/strict');
const test = require('node:test');
const {
  getImageArray,
  getMappedProductImages,
  getProductImageUrl,
  isRemoteImageUrl
} = require('./productImages');
const productImageManifest = require('../public/images/products/image-manifest.json');

test('all manifest-backed products resolve to hosted URLs', () => {
  for (const productName of Object.keys(productImageManifest)) {
    const images = getMappedProductImages(productName);

    assert.ok(images, `Expected an image mapping for ${productName}`);
    assert.ok(isRemoteImageUrl(images.main), `Expected a hosted main image for ${productName}`);
    assert.ok(images.thumbnails.every(isRemoteImageUrl), `Expected hosted thumbnails for ${productName}`);
  }
});

test('legacy local paths are not used for unmapped products', () => {
  const image = getProductImageUrl('Unmapped Product', ['/images/products/old-image.jpg']);

  assert.ok(isRemoteImageUrl(image));
  assert.equal(image.startsWith('/'), false);
});

test('seed image arrays use URLs', () => {
  assert.ok(getImageArray('Unmapped Product').every(isRemoteImageUrl));
});
