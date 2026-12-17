import type { Metadata } from 'next';
import './globals.css';
import './modes.css';
import './city.css';
import './desk.css';
import './development.css';
export const metadata: Metadata = { title: "Where's My Money?", description: '经营建筑公司，参与多人竞标、回款挑战，或带自己的公司穿越历史危机。' };
export default function RootLayout({ children }: {
    children: React.ReactNode;
}) { return <html lang="zh-CN"><body>{children}</body></html>; }
