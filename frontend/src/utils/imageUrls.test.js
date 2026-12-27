import { isValidImageUrl, parseImageUrls } from './imageUrls';

describe('image URL helpers', () => {
  test('parses comma- and line-separated URLs and trims whitespace', () => {
    expect(parseImageUrls(' https://one.example/image.jpg,\nhttps://two.example/image.jpg '))
      .toEqual(['https://one.example/image.jpg', 'https://two.example/image.jpg']);
  });

  test('accepts HTTP(S) URLs but rejects local and blob URLs', () => {
    expect(isValidImageUrl('https://images.example/image.jpg')).toBe(true);
    expect(isValidImageUrl('http://images.example/image.jpg')).toBe(true);
    expect(isValidImageUrl('/images/product.jpg')).toBe(false);
    expect(isValidImageUrl('blob:https://example.com/preview')).toBe(false);
  });
});
