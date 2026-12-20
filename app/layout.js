import "./globals.css";
// Polices hébergées par l'app (aucun appel aux serveurs de Google Fonts)
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/600.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/fraunces/700.css";
import "@fontsource/fraunces/700-italic.css";
import "@fontsource/fraunces/800.css";
import "@fontsource/fraunces/900.css";

export const metadata = {
  title: "Canymo — Coaching bien-être pour chiens",
  description: "Programme personnalisé pour la santé et le bien-être de ton chien",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Canymo",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <head>
        <meta name="theme-color" content="#1C3D2A"/>
        <meta name="mobile-web-app-capable" content="yes"/>
        <meta name="apple-mobile-web-app-capable" content="yes"/>
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>
        <meta name="apple-mobile-web-app-title" content="Canymo"/>
        <link rel="manifest" href="/manifest.json"/>
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"/>
      </head>
      <body>{children}</body>
    </html>
  );
}
