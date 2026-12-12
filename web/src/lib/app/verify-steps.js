// "Prove you run this site": where the one-line file goes on common kinds of hosting, in plain words.
export const FILE_PATH = ".well-known/w3gent-verify.txt";

export const HOSTS = [
  { id: "vercel", label: "Vercel, Next.js, Vite or similar" },
  { id: "netlify", label: "Netlify, Cloudflare Pages or another static host" },
  { id: "github-pages", label: "GitHub Pages" },
  { id: "wordpress", label: "WordPress or shared hosting (cPanel, FTP)" },
  { id: "other", label: "Something else" },
];

const PLACES = {
  vercel: { where: "public/" + FILE_PATH, note: "Put it in your project's public folder (create the .well-known folder inside it), then redeploy." },
  netlify: { where: "<publish folder>/" + FILE_PATH, note: "Put it in the folder your host publishes (often public, dist or build), then redeploy." },
  "github-pages": { where: FILE_PATH, note: "Put it at the root of the published branch. GitHub Pages hides folders that start with a dot: also add an empty file named .nojekyll at the root, then push." },
  wordpress: { where: "<site root>/" + FILE_PATH, note: "In your host's File Manager or FTP, open the folder that holds wp-config.php, create a folder named .well-known and upload the file into it." },
  other: { where: "<the folder your site serves at />/" + FILE_PATH, note: "Whatever serves your home page must also serve this file at the address shown." },
};

export const placeFor = (id) => PLACES[id] ?? PLACES.other;
export const fileText = (code) => String(code) + "\n";
