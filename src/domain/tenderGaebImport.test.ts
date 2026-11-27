import { extractTenderTextFromGaebXml } from "@/domain/tenderGaebImport";
import { parseTenderLvText } from "@/domain/tenderLv";

const gaebXml = `<?xml version="1.0" encoding="UTF-8"?>
<GAEB xmlns="http://www.gaeb.de/GAEB_DA_XML/DA83/3.3">
  <PrjInfo><PrjNo>10756</PrjNo><PrjName>Laar Logistikzentrum</PrjName></PrjInfo>
  <Award>
    <BoQ>
      <BoQInfo><BoQNo>460060</BoQNo><Name>Stahlbauarbeiten</Name></BoQInfo>
      <BoQBody>
        <BoQCtgy><RNoPart>1</RNoPart><LblTx><span>Stahlbau</span></LblTx>
          <BoQBody><BoQCtgy><RNoPart>1</RNoPart><LblTx><span>Überladeplatz</span></LblTx>
            <Itemlist>
              <Item ID="ID_10">
                <RNoPart>10</RNoPart><Qty>3.000</Qty><QU>to</QU>
                <Description><CompleteText><span>Stahlbau Überladeplatz</span></CompleteText></Description>
                <UP>2199.12</UP><IT>6597.36</IT>
              </Item>
              <Item ID="ID_20" Type="Optional">
                <RNoPart>20</RNoPart><Qty>1.000</Qty><QU>St</QU>
                <Description><CompleteText><span>Steckgeländer</span></CompleteText></Description>
              </Item>
            </Itemlist>
          </BoQCtgy></BoQBody>
        </BoQCtgy>
      </BoQBody>
    </BoQ>
  </Award>
</GAEB>`;

describe("GAEB tender import", () => {
  it("converts DA XML positions into the existing reviewed LV flow", () => {
    const extracted = extractTenderTextFromGaebXml(gaebXml);
    const parsed = parseTenderLvText(extracted.text);

    expect(extracted).toMatchObject({ itemCount: 2, warnings: [] });
    expect(parsed.document).toMatchObject({
      projectNumber: "10756",
      projectName: "Laar Logistikzentrum",
      lvNumber: "460060",
      lvName: "Stahlbauarbeiten",
    });
    expect(parsed.document.items[0]).toMatchObject({
      ordinal: "1.1.10",
      title: "Stahlbau Überladeplatz",
      quantity: 3,
      unit: "to",
      unitPrice: 2199.12,
      totalPrice: 6597.36,
      type: "normal",
    });
    expect(parsed.document.items[1]).toMatchObject({
      ordinal: "1.1.20",
      title: "Bedarfsposition Steckgeländer",
      quantity: 1,
      unit: "st",
      type: "optional",
    });
  });

  it("rejects legacy binary GAEB without guessing positions", () => {
    expect(extractTenderTextFromGaebXml("GAEB90 binary content")).toEqual({
      text: "",
      itemCount: 0,
      warnings: [
        "Die GAEB-Datei ist kein lesbares DA-XML. Ältere binäre GAEB-Formate werden noch nicht unterstützt.",
      ],
    });
  });

  it("keeps the short title and technical specification separate in a structured position", () => {
    const source = gaebXml.replace(
      "<CompleteText><span>Stahlbau Überladeplatz</span></CompleteText>",
      "<CompleteText><DetailTxt>Stahl S355, RAL 7016</DetailTxt><OutlTxt>Stahlbau Überladeplatz</OutlTxt></CompleteText>",
    );
    const { document } = parseTenderLvText(extractTenderTextFromGaebXml(source).text);
    expect(document.items[0]).toMatchObject({ title: "Stahlbau Überladeplatz", description: "Stahl S355, RAL 7016" });
  });
});
