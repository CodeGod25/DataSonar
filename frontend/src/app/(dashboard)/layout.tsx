import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { QueryProvider } from '@/components/providers/QueryProvider';

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <QueryProvider>
      <div className="min-h-screen bg-canvas">
        <Sidebar />
        <Header />
        <main className="min-h-screen bg-canvas pt-16 lg:ml-64">
          {children}
        </main>
      </div>
    </QueryProvider>
  );
}
