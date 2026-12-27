export const parseImageUrls = (value) => value
  .split(/[\n,]/)
  .map((url) => url.trim())
  .filter(Boolean);

export const isValidImageUrl = (value) => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && Boolean(url.hostname);
  } catch {
    return false;
  }
};
