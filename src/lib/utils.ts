import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function saveDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const revokeUrl = URL.revokeObjectURL.bind(URL)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  try { link.click() } finally { window.setTimeout(() => revokeUrl(url), 1000) }
}
