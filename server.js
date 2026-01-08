const express = require('express');
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

const QUOTE_FILE = path.join(__dirname, 'quote-number.json');

/**
 * Get next quotation number (auto increment)
 */
function getNextQuotationNo() {
  let quotationNo = 9000;

  if (fs.existsSync(QUOTE_FILE)) {
    const data = JSON.parse(fs.readFileSync(QUOTE_FILE, "utf8"));
    quotationNo = data.quotationNo || 9000;
  }

  quotationNo++; // increment
  fs.writeFileSync(QUOTE_FILE, JSON.stringify({ quotationNo })); // save back

  return quotationNo;
}

// API: Get current quotation number (for displaying on page load)
app.get('/current-quote', (req, res) => {
  let quotationNo = 9000;
  if (fs.existsSync(QUOTE_FILE)) {
    const data = JSON.parse(fs.readFileSync(QUOTE_FILE, 'utf8'));
    quotationNo = data.quotationNo || 9000;
  }
  res.json({ quotationNo });
});

// API: Download PDF (auto increments quotation number)
app.post("/download-pdf", async (req, res) => {
  const { inputs, flags, extraRows } = req.body;

  try {
    // 🔥 Auto increment quotation number here
    const quotationNo = getNextQuotationNo();

    const browser = await puppeteer.launch({ headless: "new" });
    const page = await browser.newPage();
    await page.goto(`https://tigerborewellsquotation.vercel.app:${PORT}`, { waitUntil: "networkidle0" });

    await page.evaluate(
      (inputs, flags, extraRows, quotationNo) => {
        // Fill inputs
        Object.keys(inputs).forEach((i) => {
          const el = document.querySelectorAll("input")[i];
          if (el) el.value = inputs[i];
        });

        // Update quotation number in DOM
        const billNoSpan = document.querySelector("#bill-no span");
        if (billNoSpan) billNoSpan.textContent = quotationNo;

        // FINO toggle
        if (flags.showFino) {
          document.querySelectorAll(".fino").forEach(el => el.style.display = "inline");
        } else {
          document.querySelectorAll(".fino").forEach(el => el.style.display = "none");
        }

        // Inject extra rows
        if (extraRows && extraRows.length) {
          const tableBody = document.getElementById("tableBody");
          extraRows.forEach(rowHTML => {
            tableBody.insertAdjacentHTML("beforeend", rowHTML);
          });
        }
      },
      inputs,
      flags,
      extraRows,
      quotationNo
    );

    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: {
        top: "10mm",
        bottom: "0mm",
        left: "5mm",
        right: "5mm"
      }
    });

    await browser.close();

    res.contentType("application/pdf");
    res.send(pdfBuffer);
  } catch (err) {
    console.error("PDF Generation Error:", err);
    res.status(500).send("PDF generation failed");
  }
});

app.listen(PORT, () => {
  console.log(`✅ Server running at http://localhost:${PORT}`);
});
