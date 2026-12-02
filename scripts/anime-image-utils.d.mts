export function originalImageUrl(value: string): string;
export function imagePath(id: string | number, role: string, source: string): string;
export function existingImage(path: string, stat: (path: string) => Promise<{ size: number }>): Promise<boolean>;