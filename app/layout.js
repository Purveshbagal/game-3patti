import './globals.css';
import { connection } from 'next/server';
import { getSettings } from '@/lib/db';

export async function generateMetadata() {
  await connection();
  return { title: (await getSettings()).business_name };
}

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
