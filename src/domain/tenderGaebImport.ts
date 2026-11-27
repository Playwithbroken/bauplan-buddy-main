export type TenderGaebExtractionResult = {
  text: string;
  itemCount: number;
  warnings: string[];
};

function normalizeText(value: string | null | undefined) {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function elementChildren(element: Element) {
  return Array.from(element.children);
}

function descendantsByLocalName(element: Element, names: string[]) {
  const wanted = new Set(names.map((name) => name.toLocaleLowerCase("de-DE")));
  return Array.from(element.getElementsByTagName("*")).filter((child) =>
    wanted.has(child.localName.toLocaleLowerCase("de-DE")),
  );
}

function firstText(element: Element, names: string[]) {
  return descendantsByLocalName(element, names)
    .map((child) => normalizeText(child.textContent))
    .find(Boolean);
}

function directScopedText(element: Element, names: string[]) {
  const wanted = new Set(names.map((name) => name.toLocaleLowerCase("de-DE")));
  const queue = [...elementChildren(element)];
  while (queue.length) {
    const current = queue.shift()!;
    if (wanted.has(current.localName.toLocaleLowerCase("de-DE"))) {
      const value = normalizeText(current.textContent);
      if (value) return value;
    }
    if (!["item", "boqctgy"].includes(current.localName.toLocaleLowerCase("de-DE"))) {
      queue.push(...elementChildren(current));
    }
  }
  return undefined;
}

function formatGaebNumber(value: string | undefined, decimals: number) {
  if (!value) return undefined;
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return undefined;
  return parsed.toLocaleString("de-DE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: decimals === 2,
  });
}

function categoryOrdinal(category: Element) {
  return (
    directScopedText(category, ["RNoPart", "RNoPartBegin"]) ??
    normalizeText(category.getAttribute("RNoPart"))
  );
}

function itemOrdinal(item: Element, index: number) {
  const categoryParts = Array.from(item.parentElement ? [item.parentElement] : [])
    .flatMap((parent) => {
      const parts: string[] = [];
      let current: Element | null = parent;
      while (current) {
        if (current.localName.toLocaleLowerCase("de-DE") === "boqctgy") {
          const part = categoryOrdinal(current);
          if (part) parts.unshift(part);
        }
        current = current.parentElement;
      }
      return parts;
    });
  const ownPart =
    directScopedText(item, ["RNoPart"]) ??
    (normalizeText(item.getAttribute("RNoPart")) ||
      normalizeText(item.getAttribute("ID")).match(/\d+/g)?.at(-1));
  const parts = [...categoryParts, ownPart].filter(Boolean);
  while (parts.length < 3) parts.unshift("0");
  return parts.join(".") || `0.0.${index + 1}`;
}

function categoryLines(item: Element) {
  const categories: Element[] = [];
  let current = item.parentElement;
  while (current) {
    if (current.localName.toLocaleLowerCase("de-DE") === "boqctgy") {
      categories.unshift(current);
    }
    current = current.parentElement;
  }
  return categories.flatMap((category, index) => {
    const ordinal = categories
      .slice(0, index + 1)
      .map(categoryOrdinal)
      .filter(Boolean)
      .join(".");
    const title =
      directScopedText(category, ["LblTx", "OutlTxt", "TextOutlTxt", "Name"]) ??
      "Ohne Titel";
    return ordinal ? [`${ordinal} . ${title}`] : [];
  });
}

function isOptionalItem(item: Element, title: string) {
  const marker = [
    item.getAttribute("Type"),
    firstText(item, ["ItemType", "BoQItemType", "Type"]),
    title,
  ]
    .filter(Boolean)
    .join(" ");
  return /optional|bedarf|eventual|alternativ/i.test(marker);
}

export function extractTenderTextFromGaebXml(
  source: string,
): TenderGaebExtractionResult {
  const trimmed = source.trim();
  if (!trimmed.startsWith("<")) {
    return {
      text: "",
      itemCount: 0,
      warnings: [
        "Die GAEB-Datei ist kein lesbares DA-XML. Ältere binäre GAEB-Formate werden noch nicht unterstützt.",
      ],
    };
  }

  const document = new DOMParser().parseFromString(trimmed, "application/xml");
  if (document.getElementsByTagName("parsererror").length) {
    return {
      text: "",
      itemCount: 0,
      warnings: ["Die GAEB-XML-Datei ist beschädigt oder unvollständig."],
    };
  }

  const root = document.documentElement;
  const items = descendantsByLocalName(root, ["Item"]);
  if (!items.length) {
    return {
      text: "",
      itemCount: 0,
      warnings: ["In der GAEB-Datei wurden keine LV-Positionen gefunden."],
    };
  }

  const projectNumber = firstText(root, ["PrjNo", "ProjectNo"]);
  const projectName = firstText(root, ["PrjName", "NamePrj", "ProjectName"]);
  const boq = descendantsByLocalName(root, ["BoQ"])[0] ?? root;
  const lvNumber = firstText(boq, ["BoQNo", "AwardNo"]);
  const lvName = firstText(boq, ["Name", "BoQName", "AwardName"]);
  const lines: string[] = [];
  if (projectNumber || projectName) {
    lines.push(`Projekt : ${[projectNumber, projectName].filter(Boolean).join(" ")}`);
  }
  if (lvNumber || lvName) {
    lines.push(`LV : ${[lvNumber, lvName].filter(Boolean).join(" ")}`);
  }

  const emittedCategories = new Set<string>();
  items.forEach((item, index) => {
    categoryLines(item).forEach((line) => {
      if (!emittedCategories.has(line)) {
        emittedCategories.add(line);
        lines.push(line);
      }
    });

    const ordinal = itemOrdinal(item, index);
    const title =
      firstText(item, ["OutlTxt", "TextOutlTxt", "ShortText", "OutlineText"]) ??
      firstText(item, ["LblTx", "CompleteText"]) ??
      `GAEB-Position ${ordinal}`;
    const complete = firstText(item, ["CompleteText", "Description"]);
    const detail = firstText(item, ["DetailTxt"]);
    // Keep extra wording from the full description when it contains more than the short title and detail.
    const description = detail && (!complete || [title, `${title} ${detail}`, `${title}${detail}`,
      `${detail} ${title}`, `${detail}${title}`].includes(complete)) ? detail : complete;
    const quantity = formatGaebNumber(firstText(item, ["Qty", "Quantity"]), 3);
    const unit = firstText(item, ["QU", "Unit"]) ?? "St";
    const unitPrice = formatGaebNumber(firstText(item, ["UP", "UnitPrice"]), 2);
    const totalPrice = formatGaebNumber(firstText(item, ["IT", "TotalPrice"]), 2);
    const optional = isOptionalItem(item, title);

    lines.push(`${ordinal} . ${optional ? "Bedarfsposition " : ""}${title}`);
    if (description && description !== title) lines.push(description);
    if (optional) lines.push("Nur Einh .- Pr .");
    if (quantity) {
      lines.push(
        `................ ${quantity} ${unit}${unitPrice ? ` ${unitPrice}` : ""}${totalPrice ? ` ${totalPrice}` : ""}`,
      );
    }
  });

  return {
    text: lines.join("\n"),
    itemCount: items.length,
    warnings: [],
  };
}

export async function extractTenderTextFromGaebFile(
  file: File,
): Promise<TenderGaebExtractionResult> {
  return extractTenderTextFromGaebXml(await file.text());
}
