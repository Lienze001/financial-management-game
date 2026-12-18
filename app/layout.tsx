import type { Metadata } from 'next';
import './globals.css';
import './modes.css';
import './city.css';
import './desk.css';
import './development.css';
const preview = {
    title: "Where's My Money?",
    description: 'Run a construction firm solo or with friends. Win bids, manage debt and keep the cash flowing.',
    images: [{ url: 'https://whereismymoney.games/wmm-icon.png', width: 512, height: 512, alt: 'A green banknote folded into an M with a question mark' }],
};
export const metadata: Metadata = {
    title: preview.title,
    description: '经营建筑公司，参与多人竞标、回款挑战，或带自己的公司穿越历史危机。',
    icons: {
        icon: { url: '/wmm-64.png', sizes: '64x64', type: 'image/png' },
        apple: { url: '/apple-touch-icon.png', sizes: '180x180' },
    },
    openGraph: { ...preview, type: 'website' },
    twitter: { ...preview, card: 'summary' },
};
export default function RootLayout({ children }: {
    children: React.ReactNode;
}) { return <html lang="zh-CN"><body>{children}</body></html>; }
