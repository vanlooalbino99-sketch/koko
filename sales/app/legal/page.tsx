import { redirect } from 'next/navigation';

// /legal mène aux mentions légales, premier des quatre documents.
export default function LegalIndex() {
  redirect('/legal/notice');
}
