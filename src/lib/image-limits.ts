export const LOCAL_IMAGE_BYTES = 20 * 1024 * 1024
export const CLOUD_IMAGE_BYTES = 4_500_000
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/avif']

export const validDimension = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 10000
