import type { Metadata } from "next";
import { Figtree, JetBrains_Mono, Syne } from "next/font/google";
import Script from "next/script";
import { ExtensionGuard } from "@/components/ExtensionGuard";
import "./globals.css";

const syne = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "Forge — Build with project agents",
  description:
    "Chat to create software. Each project gets its own Cursor agent and workspace.",
};

const STRIP_EXTENSION_DOM = `
(function () {
  var PREFIXES = ["bis_", "__processed_"];
  function bad(name) {
    return (
      name === "cz-shortcut-listen" ||
      PREFIXES.some(function (p) { return name.indexOf(p) === 0; })
    );
  }
  function strip(el) {
    if (!el || !el.attributes) return;
    var remove = [];
    for (var i = 0; i < el.attributes.length; i++) {
      var n = el.attributes[i].name;
      if (bad(n)) remove.push(n);
    }
    for (var j = 0; j < remove.length; j++) el.removeAttribute(remove[j]);
  }
  function walk(root) {
    if (root && root.nodeType === 1) strip(root);
    if (!root || !root.querySelectorAll) return;
    var all = root.querySelectorAll("*");
    for (var i = 0; i < all.length; i++) strip(all[i]);
  }
  walk(document.documentElement);
  var obs = new MutationObserver(function (muts) {
    for (var i = 0; i < muts.length; i++) {
      var m = muts[i];
      if (m.type === "attributes" && m.target && m.target.nodeType === 1) {
        strip(m.target);
      }
      if (m.addedNodes) {
        for (var k = 0; k < m.addedNodes.length; k++) walk(m.addedNodes[k]);
      }
    }
  });
  obs.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
  });
  window.addEventListener("load", function () {
    setTimeout(function () { obs.disconnect(); }, 3000);
  });
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${syne.variable} ${figtree.variable} ${jetbrains.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <Script
          id="strip-extension-dom"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: STRIP_EXTENSION_DOM }}
        />
        <ExtensionGuard />
        {children}
      </body>
    </html>
  );
}
