export type ExtractedBrandColors = {
  primary: string;
  secondary: string;
  accent: string;
};

export const DEFAULT_BRAND_COLORS: ExtractedBrandColors = {
  primary: "#3B82F6",
  secondary: "#8B5CF6",
  accent: "#10B981",
};

export const extractColorsFromImage = (
  imageData: string,
): Promise<ExtractedBrandColors> =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "Anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(DEFAULT_BRAND_COLORS);
        return;
      }

      canvas.width = 100;
      canvas.height = 100;
      ctx.drawImage(img, 0, 0, 100, 100);

      const imageDataObj = ctx.getImageData(0, 0, 100, 100);
      const pixels = imageDataObj.data;
      const colorMap: Record<string, number> = {};

      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        const a = pixels[i + 3];

        if (
          a < 128 ||
          (r > 240 && g > 240 && b > 240) ||
          (r < 15 && g < 15 && b < 15)
        ) {
          continue;
        }

        const qr = Math.round(r / 32) * 32;
        const qg = Math.round(g / 32) * 32;
        const qb = Math.round(b / 32) * 32;
        const key = `${qr},${qg},${qb}`;
        colorMap[key] = (colorMap[key] || 0) + 1;
      }

      const sortedColors = Object.entries(colorMap)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 5)
        .map(([color]) => {
          const [r, g, b] = color.split(",").map(Number);
          return { r, g, b };
        });

      if (sortedColors.length === 0) {
        resolve(DEFAULT_BRAND_COLORS);
        return;
      }

      const toHex = (r: number, g: number, b: number) =>
        "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");

      const enhanceColor = (r: number, g: number, b: number) => {
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const l = (max + min) / 2;
        const s =
          max === min
            ? 0
            : l > 0.5
              ? (max - min) / (2 - max - min)
              : (max - min) / (max + min);

        if (s < 0.3) {
          const boost = 1.5;
          const avg = (r + g + b) / 3;
          r = Math.min(255, Math.round(avg + (r - avg) * boost));
          g = Math.min(255, Math.round(avg + (g - avg) * boost));
          b = Math.min(255, Math.round(avg + (b - avg) * boost));
        }
        return { r, g, b };
      };

      const color1 = enhanceColor(
        sortedColors[0].r,
        sortedColors[0].g,
        sortedColors[0].b,
      );
      const color2 = sortedColors[1]
        ? enhanceColor(sortedColors[1].r, sortedColors[1].g, sortedColors[1].b)
        : color1;
      const color3 = sortedColors[2]
        ? enhanceColor(sortedColors[2].r, sortedColors[2].g, sortedColors[2].b)
        : color2;

      resolve({
        primary: toHex(color1.r, color1.g, color1.b),
        secondary: toHex(color2.r, color2.g, color2.b),
        accent: toHex(color3.r, color3.g, color3.b),
      });
    };
    img.src = imageData;
  });
