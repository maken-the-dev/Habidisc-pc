import Head from 'expo-router/head';

const SITE_URL = 'https://habidisc.tool.maken.dev';
const TITLE = 'Habidisc — Daily habit tracker for PC and Android';
const DESCRIPTION =
  'Habidisc is a daily habit tracker for PC and Android. Open it in the browser, link a computer from the phone, and keep habits, routines, and to-dos in sync.';
const OG_IMAGE = 'https://www.maken.dev/downloads/habidisc/screenshot.jpg';

export function SeoHead() {
  return (
    <Head>
      <title>{TITLE}</title>
      <meta name="description" content={DESCRIPTION} />
      <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
      <meta name="theme-color" content="#F0F2F0" />
      <link rel="canonical" href={`${SITE_URL}/`} />
      <meta property="og:site_name" content="Habidisc" />
      <meta property="og:title" content={TITLE} />
      <meta property="og:description" content={DESCRIPTION} />
      <meta property="og:type" content="website" />
      <meta property="og:url" content={`${SITE_URL}/`} />
      <meta property="og:image" content={OG_IMAGE} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={TITLE} />
      <meta name="twitter:description" content={DESCRIPTION} />
      <meta name="twitter:image" content={OG_IMAGE} />
    </Head>
  );
}
