import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from "react";
import { UI } from "./translations";

// Hindi and Kannada for every screen. Keys are the English text, so anything not translated yet
// simply stays in English instead of breaking. Pages can call t() directly; everything else is
// translated on screen by translateDom() below, so a new page is covered without code changes.
// Translations were drafted for the hackathon; have a native speaker review before real use.

export type Lang = "en" | "hi" | "kn";
export const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" }, { id: "hi", label: "हिंदी" }, { id: "kn", label: "ಕನ್ನಡ" },
];

type Dict = Record<string, string>;

const HI: Dict = {
  // Shell
  "Supplier": "आपूर्तिकर्ता", "Account": "खाता", "Overview": "सारांश", "Add material": "कपड़ा जोड़ें",
  "+ Add material": "+ कपड़ा जोड़ें", "Inventory": "स्टॉक", "Collections": "संग्रह", "History": "इतिहास",
  "Profile": "प्रोफ़ाइल", "Marketplace": "बाज़ार", "Log out": "लॉग आउट", "Demo account": "डेमो खाता",
  "Language": "भाषा",
  // Seller overview
  "Seller overview": "विक्रेता सारांश", "Your listed offcuts and how they are being recovered.": "आपके सूचीबद्ध कपड़े के टुकड़े और उनका पुनः उपयोग।",
  "Lots listed": "सूचीबद्ध लॉट", "Available": "उपलब्ध", "Reserved": "आरक्षित", "Collected": "एकत्र किया गया",
  "Held for a maker's request": "किसी निर्माता के अनुरोध के लिए रखा गया", "Actual weight recorded by collectors": "संग्रहकर्ता द्वारा दर्ज असली वज़न",
  "Earned": "कमाई", "Paid on hub-confirmed weight": "हब पर पुष्टि किए गए वज़न पर भुगतान", "awaiting hub weighing": "हब पर तौल बाकी",
  "Your earnings": "आपकी कमाई", "per kg of your fabric confirmed at the hub": "प्रति किलो, हब पर पुष्टि किए गए आपके कपड़े पर",
  "Earnings appear once a collector picks up your offcuts.": "संग्रहकर्ता के कपड़ा उठाने के बाद कमाई यहाँ दिखेगी।",
  "Picked up": "उठाया गया", "Lot": "लॉट", "Fabric": "कपड़ा", "Weight": "वज़न", "Status": "स्थिति", "Amount": "राशि",
  "at hub": "हब पर", "at pickup": "पिकअप पर", "Recent activity on your lots": "आपके लॉट पर हाल की गतिविधि",
  "No activity yet. List your first offcuts.": "अभी कोई गतिविधि नहीं। अपना पहला कपड़ा सूचीबद्ध करें।",
  "When": "कब", "Event": "घटना", "Quantity": "मात्रा", "Note": "टिप्पणी",
  "Illustrative demo rates. Every payout is calculated from the weight confirmed at the hub, which the collector of a batch cannot confirm themselves.":
    "उदाहरण दरें। हर भुगतान हब पर पुष्टि किए गए वज़न से तय होता है, जिसे संग्रहकर्ता स्वयं पुष्टि नहीं कर सकता।",
  // Add material
  "Add textile offcuts": "कपड़े के टुकड़े जोड़ें", "Describe what you have. A maker's request can combine your lot with others.": "बताइए आपके पास क्या है। किसी निर्माता का अनुरोध आपके लॉट को दूसरों के साथ जोड़ सकता है।",
  "List at least 2 kg per lot. Your NGO partner collects at the month-end pickup, once at least 5 kg is ready for an NGO's request.":
    "हर लॉट में कम से कम 2 किलो डालें। आपका NGO साथी महीने के अंत में पिकअप करता है, जब कम से कम 5 किलो तैयार हो।",
  "Fabric family": "कपड़े का प्रकार", "Your best guess. It stays 'supplier declared' until inspected.": "आपका अनुमान। जाँच होने तक यह 'आपूर्तिकर्ता द्वारा घोषित' रहेगा।",
  "Colour": "रंग", "Format": "आकार", "Condition": "हालत", "Approximate weight (kg)": "लगभग वज़न (किलो)",
  "Minimum 2 kg. Decimals are fine, e.g. 2.5": "कम से कम 2 किलो। दशमलव चलेगा, जैसे 2.5", "e.g. 2.5": "जैसे 2.5",
  "Available until": "कब तक उपलब्ध", "Pickup availability": "पिकअप का समय",
  "Defaults to your profile availability. Pickup address comes from your profile.": "आपकी प्रोफ़ाइल का समय और पता अपने आप लिया जाएगा।",
  "e.g. Saturday mornings": "जैसे शनिवार सुबह", "Notes for the collector": "संग्रहकर्ता के लिए नोट",
  "Private: only the assigned collector and hub staff see this.": "निजी: केवल संग्रहकर्ता और हब स्टाफ़ देख सकते हैं।",
  "Photos (up to 5, JPEG/PNG/WebP, 5 MB each)": "फ़ोटो (5 तक, JPEG/PNG/WebP, हर एक 5 MB तक)",
  "Photos help makers judge colour and size. You can delete any photo later from the lot page.": "फ़ोटो से निर्माता रंग और आकार समझते हैं। बाद में लॉट पेज से फ़ोटो हटा सकते हैं।",
  "List material": "कपड़ा सूचीबद्ध करें", "Other – type it": "अन्य – लिखें",
  "e.g. Khadi, rayon crepe": "जैसे खादी, रेयॉन", "e.g. Mustard, peacock blue": "जैसे सरसों पीला, मोर नीला",
  "e.g. Saree borders, blouse cut-outs": "जैसे साड़ी बॉर्डर, ब्लाउज़ कतरन",
  "Type the fabric": "कपड़े का नाम लिखें", "Type the colour": "रंग लिखें", "Type the format": "आकार लिखें",
  "List at least 2 kg": "कम से कम 2 किलो डालें", "Max 500 kg per lot": "एक लॉट में अधिकतम 500 किलो",
  "Enter the weight in kg": "वज़न किलो में लिखें",
  "Only JPEG, PNG or WebP images up to 5 MB are accepted.": "केवल 5 MB तक की JPEG, PNG या WebP फ़ोटो चलेंगी।",
  "Only the first 5 photos will be uploaded.": "केवल पहली 5 फ़ोटो अपलोड होंगी।",
  // Inventory / lot page
  "Quantities are calculated by the server from reservations and pickups.": "मात्रा आरक्षण और पिकअप से अपने आप गिनी जाती है।",
  "Your lots": "आपके लॉट", "All statuses": "सभी स्थितियाँ", "No lots match this filter": "इस फ़िल्टर में कोई लॉट नहीं",
  "Material": "सामग्री", "Declared": "घोषित", "Verification": "जाँच", "Listed": "सूचीबद्ध",
  "Lot details": "लॉट विवरण", "Fabric (supplier declared)": "कपड़ा (आपूर्तिकर्ता द्वारा घोषित)", "Declared weight": "घोषित वज़न",
  "Locality (public)": "इलाका (सार्वजनिक)", "Pickup address (private)": "पिकअप पता (निजी)", "Availability": "समय", "Notes": "नोट",
  "Pickup location": "पिकअप स्थान", "Private: only you, the assigned collector, hub staff and admin see this.": "निजी: केवल आप, संग्रहकर्ता, हब स्टाफ़ और एडमिन देख सकते हैं।",
  "Photos": "फ़ोटो", "Photos do not prove fibre composition.": "फ़ोटो से कपड़े की बनावट साबित नहीं होती।",
  "No photos yet.": "अभी कोई फ़ोटो नहीं।", "Add photo": "फ़ोटो जोड़ें", "Delete": "हटाएँ", "Deleting…": "हटा रहे हैं…",
  "Photo file not found": "फ़ोटो फ़ाइल नहीं मिली", "Delete one to add another.": "नई जोड़ने के लिए एक हटाएँ।",
  "Delete this photo? This cannot be undone.": "यह फ़ोटो हटाएँ? यह वापस नहीं आएगी।",
  "Withdraw lot": "लॉट वापस लें", "Withdraw this lot? Makers will no longer be matched to it.": "यह लॉट वापस लें? निर्माता इससे नहीं जुड़ेंगे।",
  "Allocations and collections": "आरक्षण और संग्रह", "Inventory ledger": "स्टॉक बही",
  "Not allocated to any request yet": "अभी किसी अनुरोध के लिए आरक्षित नहीं",
  // Collections
  "Pickups scheduled for your lots and what was actually collected.": "आपके लॉट के लिए तय पिकअप और वास्तव में कितना उठाया गया।",
  "No pickups scheduled yet": "अभी कोई पिकअप तय नहीं", "Batch": "बैच", "Scheduled": "तय समय", "Batch status": "बैच स्थिति",
  "Pickup": "पिकअप", "Planned": "योजना", "Collector": "संग्रहकर्ता", "Hub": "हब", "Not assigned yet": "अभी तय नहीं",
  "Demo hub": "डेमो हब", "Demo collector": "डेमो संग्रहकर्ता", "Demo": "डेमो",
  "Allocated": "आरक्षित मात्रा", "Append-only events for this lot.": "इस लॉट की हर घटना, जिसे बदला नहीं जा सकता।",
  "Collection": "संग्रह", "Filter by status": "स्थिति से छाँटें", "For": "किसके लिए", "Reason": "कारण", "Request": "अनुरोध",
  "Reserved quantities are managed by the platform; sellers cannot edit allocated stock.": "आरक्षित मात्रा प्लेटफ़ॉर्म संभालता है; विक्रेता इसे बदल नहीं सकते।",
  "Reserved Δ": "आरक्षण बदलाव", "Photo added": "फ़ोटो जोड़ी गई", "Photo deleted": "फ़ोटो हटाई गई", "Lot withdrawn": "लॉट वापस लिया गया",
};

const KN: Dict = {
  "Supplier": "ಪೂರೈಕೆದಾರ", "Account": "ಖಾತೆ", "Overview": "ಸಾರಾಂಶ", "Add material": "ಬಟ್ಟೆ ಸೇರಿಸಿ",
  "+ Add material": "+ ಬಟ್ಟೆ ಸೇರಿಸಿ", "Inventory": "ದಾಸ್ತಾನು", "Collections": "ಸಂಗ್ರಹಣೆ", "History": "ಇತಿಹಾಸ",
  "Profile": "ಪ್ರೊಫೈಲ್", "Marketplace": "ಮಾರುಕಟ್ಟೆ", "Log out": "ಲಾಗ್ ಔಟ್", "Demo account": "ಡೆಮೊ ಖಾತೆ",
  "Language": "ಭಾಷೆ",
  "Seller overview": "ಮಾರಾಟಗಾರರ ಸಾರಾಂಶ", "Your listed offcuts and how they are being recovered.": "ನೀವು ಪಟ್ಟಿ ಮಾಡಿದ ಬಟ್ಟೆ ತುಂಡುಗಳು ಮತ್ತು ಅವುಗಳ ಮರುಬಳಕೆ.",
  "Lots listed": "ಪಟ್ಟಿ ಮಾಡಿದ ಲಾಟ್‌ಗಳು", "Available": "ಲಭ್ಯ", "Reserved": "ಕಾಯ್ದಿರಿಸಲಾಗಿದೆ", "Collected": "ಸಂಗ್ರಹಿಸಲಾಗಿದೆ",
  "Held for a maker's request": "ತಯಾರಕರ ವಿನಂತಿಗಾಗಿ ಇರಿಸಲಾಗಿದೆ", "Actual weight recorded by collectors": "ಸಂಗ್ರಾಹಕರು ದಾಖಲಿಸಿದ ನಿಜವಾದ ತೂಕ",
  "Earned": "ಗಳಿಕೆ", "Paid on hub-confirmed weight": "ಹಬ್‌ನಲ್ಲಿ ದೃಢಪಡಿಸಿದ ತೂಕಕ್ಕೆ ಪಾವತಿ", "awaiting hub weighing": "ಹಬ್‌ನಲ್ಲಿ ತೂಕ ಬಾಕಿ",
  "Your earnings": "ನಿಮ್ಮ ಗಳಿಕೆ", "per kg of your fabric confirmed at the hub": "ಹಬ್‌ನಲ್ಲಿ ದೃಢಪಡಿಸಿದ ನಿಮ್ಮ ಬಟ್ಟೆಯ ಪ್ರತಿ ಕೆಜಿಗೆ",
  "Earnings appear once a collector picks up your offcuts.": "ಸಂಗ್ರಾಹಕರು ಬಟ್ಟೆ ತೆಗೆದುಕೊಂಡ ನಂತರ ಗಳಿಕೆ ಇಲ್ಲಿ ಕಾಣುತ್ತದೆ.",
  "Picked up": "ತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ", "Lot": "ಲಾಟ್", "Fabric": "ಬಟ್ಟೆ", "Weight": "ತೂಕ", "Status": "ಸ್ಥಿತಿ", "Amount": "ಮೊತ್ತ",
  "at hub": "ಹಬ್‌ನಲ್ಲಿ", "at pickup": "ಪಿಕಪ್‌ನಲ್ಲಿ", "Recent activity on your lots": "ನಿಮ್ಮ ಲಾಟ್‌ಗಳ ಇತ್ತೀಚಿನ ಚಟುವಟಿಕೆ",
  "No activity yet. List your first offcuts.": "ಇನ್ನೂ ಯಾವುದೇ ಚಟುವಟಿಕೆ ಇಲ್ಲ. ನಿಮ್ಮ ಮೊದಲ ಬಟ್ಟೆ ತುಂಡುಗಳನ್ನು ಪಟ್ಟಿ ಮಾಡಿ.",
  "When": "ಯಾವಾಗ", "Event": "ಘಟನೆ", "Quantity": "ಪ್ರಮಾಣ", "Note": "ಟಿಪ್ಪಣಿ",
  "Illustrative demo rates. Every payout is calculated from the weight confirmed at the hub, which the collector of a batch cannot confirm themselves.":
    "ಉದಾಹರಣೆ ದರಗಳು. ಪ್ರತಿ ಪಾವತಿಯನ್ನು ಹಬ್‌ನಲ್ಲಿ ದೃಢಪಡಿಸಿದ ತೂಕದಿಂದ ಲೆಕ್ಕ ಹಾಕಲಾಗುತ್ತದೆ; ಸಂಗ್ರಾಹಕರು ಅದನ್ನು ತಾವೇ ದೃಢಪಡಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.",
  "Add textile offcuts": "ಬಟ್ಟೆ ತುಂಡುಗಳನ್ನು ಸೇರಿಸಿ", "Describe what you have. A maker's request can combine your lot with others.": "ನಿಮ್ಮಲ್ಲಿ ಏನಿದೆ ಎಂದು ತಿಳಿಸಿ. ತಯಾರಕರ ವಿನಂತಿ ನಿಮ್ಮ ಲಾಟ್ ಅನ್ನು ಇತರರೊಂದಿಗೆ ಸೇರಿಸಬಹುದು.",
  "List at least 2 kg per lot. Your NGO partner collects at the month-end pickup, once at least 5 kg is ready for an NGO's request.":
    "ಪ್ರತಿ ಲಾಟ್‌ನಲ್ಲಿ ಕನಿಷ್ಠ 2 ಕೆಜಿ ಪಟ್ಟಿ ಮಾಡಿ. ಕನಿಷ್ಠ 5 ಕೆಜಿ ಸಿದ್ಧವಾದಾಗ ನಿಮ್ಮ NGO ಪಾಲುದಾರರು ತಿಂಗಳ ಕೊನೆಯಲ್ಲಿ ಸಂಗ್ರಹಿಸುತ್ತಾರೆ.",
  "Fabric family": "ಬಟ್ಟೆಯ ಪ್ರಕಾರ", "Your best guess. It stays 'supplier declared' until inspected.": "ನಿಮ್ಮ ಅಂದಾಜು. ಪರಿಶೀಲನೆಯವರೆಗೆ ಇದು 'ಪೂರೈಕೆದಾರರು ಘೋಷಿಸಿದ್ದು' ಆಗಿರುತ್ತದೆ.",
  "Colour": "ಬಣ್ಣ", "Format": "ಆಕಾರ", "Condition": "ಸ್ಥಿತಿ", "Approximate weight (kg)": "ಅಂದಾಜು ತೂಕ (ಕೆಜಿ)",
  "Minimum 2 kg. Decimals are fine, e.g. 2.5": "ಕನಿಷ್ಠ 2 ಕೆಜಿ. ದಶಮಾಂಶ ಸರಿ, ಉದಾ. 2.5", "e.g. 2.5": "ಉದಾ. 2.5",
  "Available until": "ಯಾವಾಗಿನವರೆಗೆ ಲಭ್ಯ", "Pickup availability": "ಪಿಕಪ್ ಸಮಯ",
  "Defaults to your profile availability. Pickup address comes from your profile.": "ನಿಮ್ಮ ಪ್ರೊಫೈಲ್‌ನ ಸಮಯ ಮತ್ತು ವಿಳಾಸ ತಾನಾಗಿ ಬಳಸಲಾಗುತ್ತದೆ.",
  "e.g. Saturday mornings": "ಉದಾ. ಶನಿವಾರ ಬೆಳಿಗ್ಗೆ", "Notes for the collector": "ಸಂಗ್ರಾಹಕರಿಗೆ ಟಿಪ್ಪಣಿ",
  "Private: only the assigned collector and hub staff see this.": "ಖಾಸಗಿ: ನಿಯೋಜಿತ ಸಂಗ್ರಾಹಕರು ಮತ್ತು ಹಬ್ ಸಿಬ್ಬಂದಿ ಮಾತ್ರ ನೋಡುತ್ತಾರೆ.",
  "Photos (up to 5, JPEG/PNG/WebP, 5 MB each)": "ಫೋಟೋಗಳು (5ರವರೆಗೆ, JPEG/PNG/WebP, ತಲಾ 5 MB)",
  "Photos help makers judge colour and size. You can delete any photo later from the lot page.": "ಫೋಟೋಗಳು ತಯಾರಕರಿಗೆ ಬಣ್ಣ ಮತ್ತು ಗಾತ್ರ ತಿಳಿಯಲು ಸಹಾಯ ಮಾಡುತ್ತವೆ. ನಂತರ ಲಾಟ್ ಪುಟದಿಂದ ಅಳಿಸಬಹುದು.",
  "List material": "ಬಟ್ಟೆ ಪಟ್ಟಿ ಮಾಡಿ", "Other – type it": "ಇತರೆ – ಬರೆಯಿರಿ",
  "e.g. Khadi, rayon crepe": "ಉದಾ. ಖಾದಿ, ರೇಯಾನ್", "e.g. Mustard, peacock blue": "ಉದಾ. ಸಾಸಿವೆ ಹಳದಿ, ನವಿಲು ನೀಲಿ",
  "e.g. Saree borders, blouse cut-outs": "ಉದಾ. ಸೀರೆ ಅಂಚು, ಬ್ಲೌಸ್ ಕತ್ತರಿಸಿದ ತುಂಡು",
  "Type the fabric": "ಬಟ್ಟೆಯ ಹೆಸರು ಬರೆಯಿರಿ", "Type the colour": "ಬಣ್ಣ ಬರೆಯಿರಿ", "Type the format": "ಆಕಾರ ಬರೆಯಿರಿ",
  "List at least 2 kg": "ಕನಿಷ್ಠ 2 ಕೆಜಿ ಪಟ್ಟಿ ಮಾಡಿ", "Max 500 kg per lot": "ಒಂದು ಲಾಟ್‌ಗೆ ಗರಿಷ್ಠ 500 ಕೆಜಿ",
  "Enter the weight in kg": "ತೂಕವನ್ನು ಕೆಜಿಯಲ್ಲಿ ಬರೆಯಿರಿ",
  "Only JPEG, PNG or WebP images up to 5 MB are accepted.": "5 MB ವರೆಗಿನ JPEG, PNG ಅಥವಾ WebP ಫೋಟೋಗಳು ಮಾತ್ರ.",
  "Only the first 5 photos will be uploaded.": "ಮೊದಲ 5 ಫೋಟೋಗಳು ಮಾತ್ರ ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತವೆ.",
  "Quantities are calculated by the server from reservations and pickups.": "ಪ್ರಮಾಣವನ್ನು ಕಾಯ್ದಿರಿಸುವಿಕೆ ಮತ್ತು ಪಿಕಪ್‌ನಿಂದ ತಾನಾಗಿ ಲೆಕ್ಕ ಹಾಕಲಾಗುತ್ತದೆ.",
  "Your lots": "ನಿಮ್ಮ ಲಾಟ್‌ಗಳು", "All statuses": "ಎಲ್ಲಾ ಸ್ಥಿತಿಗಳು", "No lots match this filter": "ಈ ಫಿಲ್ಟರ್‌ಗೆ ಯಾವುದೇ ಲಾಟ್ ಇಲ್ಲ",
  "Material": "ಸಾಮಗ್ರಿ", "Declared": "ಘೋಷಿತ", "Verification": "ಪರಿಶೀಲನೆ", "Listed": "ಪಟ್ಟಿ ಮಾಡಿದ ದಿನ",
  "Lot details": "ಲಾಟ್ ವಿವರ", "Fabric (supplier declared)": "ಬಟ್ಟೆ (ಪೂರೈಕೆದಾರರು ಘೋಷಿಸಿದ್ದು)", "Declared weight": "ಘೋಷಿತ ತೂಕ",
  "Locality (public)": "ಪ್ರದೇಶ (ಸಾರ್ವಜನಿಕ)", "Pickup address (private)": "ಪಿಕಪ್ ವಿಳಾಸ (ಖಾಸಗಿ)", "Availability": "ಸಮಯ", "Notes": "ಟಿಪ್ಪಣಿಗಳು",
  "Pickup location": "ಪಿಕಪ್ ಸ್ಥಳ", "Private: only you, the assigned collector, hub staff and admin see this.": "ಖಾಸಗಿ: ನೀವು, ಸಂಗ್ರಾಹಕರು, ಹಬ್ ಸಿಬ್ಬಂದಿ ಮತ್ತು ಆಡ್ಮಿನ್ ಮಾತ್ರ ನೋಡುತ್ತಾರೆ.",
  "Photos": "ಫೋಟೋಗಳು", "Photos do not prove fibre composition.": "ಫೋಟೋಗಳು ಬಟ್ಟೆಯ ನಾರಿನ ಸಂಯೋಜನೆಯನ್ನು ಸಾಬೀತುಪಡಿಸುವುದಿಲ್ಲ.",
  "No photos yet.": "ಇನ್ನೂ ಫೋಟೋ ಇಲ್ಲ.", "Add photo": "ಫೋಟೋ ಸೇರಿಸಿ", "Delete": "ಅಳಿಸಿ", "Deleting…": "ಅಳಿಸಲಾಗುತ್ತಿದೆ…",
  "Photo file not found": "ಫೋಟೋ ಫೈಲ್ ಸಿಗಲಿಲ್ಲ", "Delete one to add another.": "ಹೊಸದನ್ನು ಸೇರಿಸಲು ಒಂದನ್ನು ಅಳಿಸಿ.",
  "Delete this photo? This cannot be undone.": "ಈ ಫೋಟೋ ಅಳಿಸಬೇಕೆ? ಮರಳಿ ಪಡೆಯಲು ಸಾಧ್ಯವಿಲ್ಲ.",
  "Withdraw lot": "ಲಾಟ್ ಹಿಂಪಡೆಯಿರಿ", "Withdraw this lot? Makers will no longer be matched to it.": "ಈ ಲಾಟ್ ಹಿಂಪಡೆಯಬೇಕೆ? ತಯಾರಕರಿಗೆ ಇದು ಹೊಂದಾಣಿಕೆಯಾಗುವುದಿಲ್ಲ.",
  "Allocations and collections": "ಕಾಯ್ದಿರಿಸುವಿಕೆ ಮತ್ತು ಸಂಗ್ರಹಣೆ", "Inventory ledger": "ದಾಸ್ತಾನು ದಾಖಲೆ",
  "Not allocated to any request yet": "ಇನ್ನೂ ಯಾವುದೇ ವಿನಂತಿಗೆ ಕಾಯ್ದಿರಿಸಿಲ್ಲ",
  "Pickups scheduled for your lots and what was actually collected.": "ನಿಮ್ಮ ಲಾಟ್‌ಗಳಿಗೆ ನಿಗದಿತ ಪಿಕಪ್ ಮತ್ತು ನಿಜವಾಗಿ ಸಂಗ್ರಹಿಸಿದ್ದು.",
  "No pickups scheduled yet": "ಇನ್ನೂ ಯಾವುದೇ ಪಿಕಪ್ ನಿಗದಿಯಾಗಿಲ್ಲ", "Batch": "ಬ್ಯಾಚ್", "Scheduled": "ನಿಗದಿತ ಸಮಯ", "Batch status": "ಬ್ಯಾಚ್ ಸ್ಥಿತಿ",
  "Pickup": "ಪಿಕಪ್", "Planned": "ಯೋಜಿತ", "Collector": "ಸಂಗ್ರಾಹಕ", "Hub": "ಹಬ್", "Not assigned yet": "ಇನ್ನೂ ನಿಯೋಜಿಸಿಲ್ಲ",
  "Demo hub": "ಡೆಮೊ ಹಬ್", "Demo collector": "ಡೆಮೊ ಸಂಗ್ರಾಹಕ", "Demo": "ಡೆಮೊ",
  "Allocated": "ಕಾಯ್ದಿರಿಸಿದ ಪ್ರಮಾಣ", "Append-only events for this lot.": "ಈ ಲಾಟ್‌ನ ಪ್ರತಿ ಘಟನೆ, ಬದಲಾಯಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.",
  "Collection": "ಸಂಗ್ರಹಣೆ", "Filter by status": "ಸ್ಥಿತಿಯಿಂದ ಫಿಲ್ಟರ್ ಮಾಡಿ", "For": "ಯಾರಿಗಾಗಿ", "Reason": "ಕಾರಣ", "Request": "ವಿನಂತಿ",
  "Reserved quantities are managed by the platform; sellers cannot edit allocated stock.": "ಕಾಯ್ದಿರಿಸಿದ ಪ್ರಮಾಣವನ್ನು ವೇದಿಕೆ ನಿರ್ವಹಿಸುತ್ತದೆ; ಮಾರಾಟಗಾರರು ಬದಲಾಯಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.",
  "Reserved Δ": "ಕಾಯ್ದಿರಿಸುವಿಕೆ ಬದಲಾವಣೆ", "Photo added": "ಫೋಟೋ ಸೇರಿಸಲಾಗಿದೆ", "Photo deleted": "ಫೋಟೋ ಅಳಿಸಲಾಗಿದೆ", "Lot withdrawn": "ಲಾಟ್ ಹಿಂಪಡೆಯಲಾಗಿದೆ",
};

// Shared vocabulary: what label() shows for fabric, colour, format, condition and statuses.
const HI_VOCAB: Dict = {
  cotton: "सूती", denim: "डेनिम", polyester: "पॉलिएस्टर", nylon: "नायलॉन", wool: "ऊनी", silk: "रेशम", linen: "लिनन",
  viscose: "विस्कोस", elastane_blend: "इलास्टेन मिश्रण", mixed: "मिश्रित", unknown: "पता नहीं", other: "अन्य",
  white: "सफ़ेद", black: "काला", grey: "स्लेटी", red: "लाल", pink: "गुलाबी", orange: "नारंगी", yellow: "पीला", green: "हरा",
  blue: "नीला", navy: "गहरा नीला", purple: "बैंगनी", brown: "भूरा", beige: "बादामी", multicolour: "बहुरंगी", printed: "छपा हुआ",
  large_patch: "बड़ा टुकड़ा", medium_patch: "मध्यम टुकड़ा", small_patch: "छोटा टुकड़ा", strip: "पट्टी", narrow_strip: "पतली पट्टी",
  trim: "किनारी", mixed_pieces: "मिले-जुले टुकड़े",
  clean_dry: "साफ़ और सूखा", dusty: "धूल भरा", stained: "दाग वाला", damaged: "फटा/खराब", wet: "गीला", contaminated: "दूषित",
  household: "घरेलू", tailoring_shop: "दर्ज़ी की दुकान", workshop: "कार्यशाला",
  available: "उपलब्ध", partially_reserved: "आंशिक आरक्षित", reserved: "आरक्षित", collected: "एकत्र", withdrawn: "वापस लिया",
  expired: "समाप्त", rejected: "अस्वीकृत", pending: "बाकी", arrived: "पहुँचे", skipped: "छोड़ा गया", proposed: "प्रस्तावित",
  assigned: "सौंपा गया", in_progress: "जारी", received: "प्राप्त", completed: "पूर्ण", cancelled: "रद्द", confirmed: "पुष्ट",
  released: "छोड़ा गया", in_collection: "संग्रह में", listed: "सूचीबद्ध", scheduled: "तय", processed: "संसाधित",
  verification_upgraded: "जाँच बढ़ी", correction: "सुधार",
  declared: "आपूर्तिकर्ता द्वारा घोषित", collector_inspected: "संग्रहकर्ता द्वारा जाँचा", processor_verified: "प्रोसेसर द्वारा सत्यापित",
};
const KN_VOCAB: Dict = {
  cotton: "ಹತ್ತಿ", denim: "ಡೆನಿಮ್", polyester: "ಪಾಲಿಯೆಸ್ಟರ್", nylon: "ನೈಲಾನ್", wool: "ಉಣ್ಣೆ", silk: "ರೇಷ್ಮೆ", linen: "ಲಿನನ್",
  viscose: "ವಿಸ್ಕೋಸ್", elastane_blend: "ಎಲಾಸ್ಟೇನ್ ಮಿಶ್ರಣ", mixed: "ಮಿಶ್ರ", unknown: "ಗೊತ್ತಿಲ್ಲ", other: "ಇತರೆ",
  white: "ಬಿಳಿ", black: "ಕಪ್ಪು", grey: "ಬೂದು", red: "ಕೆಂಪು", pink: "ಗುಲಾಬಿ", orange: "ಕಿತ್ತಳೆ", yellow: "ಹಳದಿ", green: "ಹಸಿರು",
  blue: "ನೀಲಿ", navy: "ಕಡು ನೀಲಿ", purple: "ನೇರಳೆ", brown: "ಕಂದು", beige: "ತಿಳಿ ಕಂದು", multicolour: "ಬಹುವರ್ಣ", printed: "ಮುದ್ರಿತ",
  large_patch: "ದೊಡ್ಡ ತುಂಡು", medium_patch: "ಮಧ್ಯಮ ತುಂಡು", small_patch: "ಸಣ್ಣ ತುಂಡು", strip: "ಪಟ್ಟಿ", narrow_strip: "ಕಿರಿದಾದ ಪಟ್ಟಿ",
  trim: "ಅಂಚು", mixed_pieces: "ಮಿಶ್ರ ತುಂಡುಗಳು",
  clean_dry: "ಸ್ವಚ್ಛ ಮತ್ತು ಒಣ", dusty: "ಧೂಳಿನ", stained: "ಕಲೆ ಇರುವ", damaged: "ಹಾಳಾದ", wet: "ಒದ್ದೆ", contaminated: "ಕಲುಷಿತ",
  household: "ಮನೆ", tailoring_shop: "ಟೈಲರ್ ಅಂಗಡಿ", workshop: "ಕಾರ್ಯಾಗಾರ",
  available: "ಲಭ್ಯ", partially_reserved: "ಭಾಗಶಃ ಕಾಯ್ದಿರಿಸಲಾಗಿದೆ", reserved: "ಕಾಯ್ದಿರಿಸಲಾಗಿದೆ", collected: "ಸಂಗ್ರಹಿಸಲಾಗಿದೆ",
  withdrawn: "ಹಿಂಪಡೆಯಲಾಗಿದೆ", expired: "ಅವಧಿ ಮುಗಿದಿದೆ", rejected: "ತಿರಸ್ಕೃತ", pending: "ಬಾಕಿ", arrived: "ತಲುಪಿದೆ",
  skipped: "ಬಿಟ್ಟುಬಿಡಲಾಗಿದೆ", proposed: "ಪ್ರಸ್ತಾಪಿತ", assigned: "ನಿಯೋಜಿಸಲಾಗಿದೆ", in_progress: "ಪ್ರಗತಿಯಲ್ಲಿದೆ", received: "ಸ್ವೀಕರಿಸಲಾಗಿದೆ",
  completed: "ಪೂರ್ಣಗೊಂಡಿದೆ", cancelled: "ರದ್ದು", confirmed: "ದೃಢಪಡಿಸಲಾಗಿದೆ", released: "ಬಿಡುಗಡೆ", in_collection: "ಸಂಗ್ರಹಣೆಯಲ್ಲಿ",
  listed: "ಪಟ್ಟಿ ಮಾಡಲಾಗಿದೆ", scheduled: "ನಿಗದಿಯಾಗಿದೆ", processed: "ಸಂಸ್ಕರಿಸಲಾಗಿದೆ", verification_upgraded: "ಪರಿಶೀಲನೆ ಹೆಚ್ಚಿದೆ",
  correction: "ತಿದ್ದುಪಡಿ", declared: "ಪೂರೈಕೆದಾರರು ಘೋಷಿಸಿದ್ದು", collector_inspected: "ಸಂಗ್ರಾಹಕರು ಪರಿಶೀಲಿಸಿದ್ದು",
  processor_verified: "ಸಂಸ್ಕಾರಕರು ದೃಢಪಡಿಸಿದ್ದು",
};

// The shared screen dictionary fills in behind the hand-written seller entries above.
const fromUI = (i: 0 | 1): Dict => Object.fromEntries(Object.entries(UI).map(([en, tr]) => [en, tr[i]]));
// Vocabulary values also appear as English labels ("Clean dry", "tailoring shop"), e.g. inside
// server sentences, so each one is reachable by its spelled-out form too.
const spelled = (vocab: Dict): Dict => Object.fromEntries(Object.entries(vocab).map(([k, v]) => [k.replace(/_/g, " "), v]));
const TEXT: Record<Lang, Dict> = {
  en: {},
  hi: { ...spelled(HI_VOCAB), ...fromUI(0), ...HI },
  kn: { ...spelled(KN_VOCAB), ...fromUI(1), ...KN },
};
const VOCAB: Record<Lang, Dict> = { en: {}, hi: HI_VOCAB, kn: KN_VOCAB };
const KEY = "rethread.lang";

// Module-level so plain helpers like label() can translate without a hook. The provider remounts
// the app when the language changes, so every screen re-renders in the new language at once.
let current: Lang = (() => {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "hi" || saved === "kn" ? saved : "en";
  } catch {
    return "en";
  }
})();

/** Translate a piece of interface text (the English text is the key). */
export function t(text: string | undefined | null): string {
  if (!text) return "";
  return TEXT[current][text] ?? text;
}

/** Translated vocabulary value (fabric, colour, status…), or undefined when English applies. */
export function vocab(value: string): string | undefined {
  return VOCAB[current][value];
}

// --- On-screen translation -------------------------------------------------------------------
// React owns the DOM, but it only ever replaces a text node's value or removes the node, so
// rewriting nodeValue in place is safe: if React later writes new English, the observer sees the
// change and translates it again. Elements marked translate="no" (codes, names) are left alone.

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "CODE", "PRE", "NOSCRIPT"]);
const ATTRS = ["placeholder", "title", "aria-label", "alt"];
// Numbers, weights, money and record codes stay as they are; the words around them (and each
// sentence of a longer message) are looked up separately.
const TOKEN = /(₹\s?[\d,]+(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s?(?:kg|g|km|cm|%)?|[A-Z]{2,4}-\d{2}-[A-Z0-9]{4,}|\.(?=\s)|[·•—–→←×≈()/:,;!?])/;

// Server sentences built from a template, e.g. the matching explanation "exact denim match".
// {1}, {2} are filled with the translated captured words.
const PATTERNS: [RegExp, string, string][] = [
  [/^Request at least ([\d.]+) kg: the collection partner picks up from [\d.]+ kg for (NGOs|individual makers)$/,
    "कम से कम {1} kg का अनुरोध करें: {2} के लिए संग्रह साझेदार {1} kg से पिकअप करता है",
    "ಕನಿಷ್ಠ {1} kg ವಿನಂತಿಸಿ: {2} ಗಾಗಿ ಸಂಗ್ರಹ ಪಾಲುದಾರರು {1} kg ಯಿಂದ ಪಿಕಪ್ ಮಾಡುತ್ತಾರೆ"],
  [/^Select at least ([\d.]+) kg; ([\d.]+) kg is selected$/, "कम से कम {1} kg चुनें; अभी {2} kg चुना गया है",
    "ಕನಿಷ್ಠ {1} kg ಆಯ್ಕೆಮಾಡಿ; ಈಗ {2} kg ಆಯ್ಕೆಯಾಗಿದೆ"],
  [/^Your account collects from ([\d.]+) kg; this stock is smaller$/, "आपका खाता {1} kg से लेता है; यह स्टॉक छोटा है",
    "ನಿಮ್ಮ ಖಾತೆ {1} kg ಯಿಂದ ಪಡೆಯುತ್ತದೆ; ಈ ದಾಸ್ತಾನು ಚಿಕ್ಕದು"],
  [/^exact (.+) match$/i, "{1} का सटीक मेल", "{1} ನಿಖರ ಹೊಂದಾಣಿಕೆ"],
  [/^(.+) condition$/i, "{1} हालत", "{1} ಸ್ಥಿತಿ"],
  [/^colour (.+) is not in the preferred list$/i, "रंग {1} पसंदीदा सूची में नहीं", "ಬಣ್ಣ {1} ಆದ್ಯತೆಯ ಪಟ್ಟಿಯಲ್ಲಿಲ್ಲ"],
  [/^colour (.+) is rejected$/i, "रंग {1} अस्वीकृत है", "ಬಣ್ಣ {1} ತಿರಸ್ಕೃತ"],
  [/^condition '(.+)' is not accepted$/i, "हालत '{1}' स्वीकार नहीं", "ಸ್ಥಿತಿ '{1}' ಒಪ್ಪಿಲ್ಲ"],
  [/^(.+) is not compatible with (.+)$/i, "{1}, {2} से मेल नहीं खाता", "{1}, {2} ಜೊತೆ ಹೊಂದುವುದಿಲ್ಲ"],
  [/^lot is (.+)$/i, "लॉट {1} है", "ಲಾಟ್ {1}"],
  [/^Received and inspected at (.+)$/, "{1} पर प्राप्त और जाँचा गया", "{1} ನಲ್ಲಿ ಸ್ವೀಕರಿಸಿ ಪರಿಶೀಲಿಸಲಾಗಿದೆ"],
  [/^Photo for (.+)$/, "{1} की फ़ोटो", "{1} ಫೋಟೋ"],
  [/^Price for (.+)$/, "{1} की कीमत", "{1} ಬೆಲೆ"],
  [/^Delete photo (.+)$/, "फ़ोटो {1} हटाएँ", "ಫೋಟೋ {1} ಅಳಿಸಿ"],
  [/^Select (.+)$/, "{1} चुनें", "{1} ಆಯ್ಕೆಮಾಡಿ"],
  [/^Grant (.+)$/, "{1} अनुमति दें", "{1} ಅನುಮತಿ ನೀಡಿ"],
  [/^Revoke (.+)$/, "{1} अनुमति हटाएँ", "{1} ಅನುಮತಿ ತೆಗೆಯಿರಿ"],
];

function lookupCore(text: string, depth = 0): string | undefined {
  const dict = TEXT[current];
  const hit = dict[text] ?? dict[text.toLowerCase()] ?? dict[text.charAt(0).toUpperCase() + text.slice(1)];
  if (hit !== undefined || depth > 1) return hit;
  const col = current === "hi" ? 1 : 2;
  for (const p of PATTERNS) {
    const m = text.match(p[0]);
    if (m) return (p[col] as string).replace(/\{(\d)\}/g, (_, i) => lookupCore(m[+i], depth + 1) ?? m[+i]);
  }
  return undefined;
}

/** Dictionary lookup that ignores punctuation at either end, e.g. ". Exact pickup …" or "Hub:". */
function lookup(text: string): string | undefined {
  const m = text.match(/^([.,;:!?·\s]*)([\s\S]*?)([.,;:!?…\s]*)$/)!;
  const hit = lookupCore(text) ?? (m[2] && m[2] !== text ? lookupCore(m[2]) : undefined);
  if (hit === undefined) return undefined;
  return lookupCore(text) !== undefined ? hit : m[1] + hit + m[3];
}

/** Translate one string, or return null when nothing in it is known. */
function translateString(raw: string): string | null {
  const core = raw.trim();
  if (!core || !/[A-Za-z]{2}/.test(core)) return null;
  const lead = raw.slice(0, raw.indexOf(core));
  const trail = raw.slice(lead.length + core.length);
  const whole = lookup(core);
  if (whole !== undefined) return whole === core ? null : lead + whole + trail;
  // Mixed text such as "3 sources · traceable": translate each word run between the tokens.
  let changed = false;
  const parts = core.split(TOKEN).map((part) => {
    const words = part.trim();
    if (!words || !/[A-Za-z]{2}/.test(words)) return part;
    const hit = lookup(words);
    if (hit === undefined || hit === words) return part;
    changed = true;
    return part.replace(words, hit);
  });
  return changed ? lead + parts.join("") + trail : null;
}

const optedOut = (el: Element) => !!el.closest("[translate='no'], .notranslate, [contenteditable='true']");
// Text inside these tags is never touched; their placeholder/title attributes still are.
const skipped = (el: Element | null): boolean => !el || SKIP_TAGS.has(el.tagName) || optedOut(el);

function translateNode(node: Node) {
  if (current === "en") return;
  if (node.nodeType === Node.TEXT_NODE) {
    if (skipped(node.parentElement)) return;
    const next = translateString(node.nodeValue ?? "");
    if (next !== null && next !== node.nodeValue) node.nodeValue = next;
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE || optedOut(node as Element)) return;
  const root = node as Element;
  for (const el of [root, ...Array.from(root.querySelectorAll(ATTRS.map((a) => `[${a}]`).join(",")))]) {
    for (const attr of ATTRS) {
      const value = el.getAttribute(attr);
      const next = value && !optedOut(el) ? translateString(value) : null;
      if (next !== null && next !== value) el.setAttribute(attr, next);
    }
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) translateNode(n);
}

/** Keep everything on the page in the chosen language, including text added later by live updates. */
function useDomTranslation(lang: Lang) {
  useEffect(() => {
    if (lang === "en") return;
    translateNode(document.body);
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "childList") r.addedNodes.forEach(translateNode);
        else if (r.type === "characterData") translateNode(r.target);
        else if (r.type === "attributes") translateNode(r.target);
      }
    });
    observer.observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ATTRS });
    return () => observer.disconnect();
  }, [lang]);
}

/** Translate text that never reaches the page, e.g. a window.confirm() question. */
export function tr(text: string): string {
  return current === "en" ? text : translateString(text) ?? text;
}

/** Locale for dates and numbers in the chosen language. */
export const locale = () => (current === "hi" ? "hi-IN" : current === "kn" ? "kn-IN" : "en-IN");

const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: current, setLang: () => {} });

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(current);
  useDomTranslation(lang);
  const setLang = (l: Lang) => {
    current = l;
    try { localStorage.setItem(KEY, l); } catch { /* storage blocked: choice lasts this visit */ }
    document.documentElement.lang = l;
    setLangState(l);
  };
  return (
    <LangContext.Provider value={{ lang, setLang }}>
      <Fragment key={lang}>{children}</Fragment>
    </LangContext.Provider>
  );
}

export const useLang = () => useContext(LangContext);

/** Compact English / हिंदी / ಕನ್ನಡ switch for the top bars. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { lang, setLang } = useLang();
  return (
    <div role="group" aria-label="Language" className={`inline-flex rounded-xl bg-white p-0.5 ring-1 ring-sand-200 ${className}`}>
      {LANGS.map((l) => (
        <button key={l.id} type="button" onClick={() => setLang(l.id)} aria-pressed={lang === l.id}
          className={`rounded-lg px-2 py-1 text-xs font-medium transition ${lang === l.id ? "bg-forest-600 text-white" : "text-charcoal-600 hover:text-forest-700"}`}>
          {l.label}
        </button>
      ))}
    </div>
  );
}
