# HEMIS Format Specification

MasteryQuiz uses the standard **HEMIS** plain-text test format for bulk importing, validating, and exporting multiple-choice exam questions.

---

## Syntax Rules

Every question block follows three simple delimiter rules:

| Token | Role | Rule |
| :---: | :--- | :--- |
| `++++` | Question Separator | Placed on its own line at the end of each question block to separate questions. |
| `====` | Part Separator | Placed on its own line between the question stem and each answer option. |
| `#` | Correct Answer Marker | Placed immediately before the single correct answer option (`#Option`). |

### Validation Requirements

1. **4 Options Recommended:** Each question block should contain 1 stem followed by 4 options separated by `====`.
2. **One Correct Option:** Exactly one option must begin with `#` (leading spaces after `#` are trimmed automatically).
3. **Alphabet Support:** Both the **2026 Uzbek Latin alphabet** (`ö`, `ğ`, `ş`, `ç`) and legacy apostrophe forms (`o'`, `g'`, `sh`, `ch`) are preserved verbatim during manual HEMIS import.

---

## Example

```text
Özbekistonning poytaxti qaysi şahar?
====
Samarqand
====
#Toşkent
====
Buxoro
====
Xiva
++++

Which data structure uses FIFO (First In, First Out) ordering?
====
Stack
====
#Queue
====
Binary Search Tree
====
Hash Table
++++
```

---

## File Upload & AI Auto-Formatting

On the **Import** tab, you do not have to format documents by hand:

1. **Upload or Drop a File:** Drag and drop `.pdf`, `.docx`, `.txt`, `.csv`, or `.json` files (up to **5 MB**).
   - Plain text formats (`.txt`, `.csv`, `.json`) are read directly via `FileReader`.
   - Complex documents are extracted in the browser using lazy-loaded `pdfjs-dist` (PDF) and `mammoth` (DOCX).
2. **Automatic Detection:** MasteryQuiz checks whether the extracted text already contains valid `++++`, `====`, and `#` delimiters.
3. **AI Auto-Formatter (`AI bilan formatlaş` / `Auto-format with AI`):**
   - If the extracted text is **not** in HEMIS format, an **Auto-format with AI** button appears.
   - Clicking it sends the raw text to `/api/generate-questions` (`mode: "format-hemis"`), prompting **Google Gemini** to strip numbering/letter prefixes (`1.`, `A)`), detect answer keys when present, and restructure the content into strict `++++` / `====` / `#` blocks.
   - **25,000-Character Safeguard:** If extracted text exceeds **25,000 characters**, MasteryQuiz blocks the AI request with a warning toast so you can split the document into smaller batches without hitting API token or timeout limits.
4. **Review Before Saving:** The formatted output replaces the editor textarea so you can inspect, edit, validate (**Savollarni tekşiriş / Validate Questions**), and assign topics or difficulty levels before saving to your pack.
