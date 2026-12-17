import { render, screen } from '@testing-library/react';
import { Sidebar } from '@/components/layout/Sidebar';

// Mock Next.js router
jest.mock('next/navigation', () => ({
  usePathname: () => '/',
}));

// Mock Zustand Store
jest.mock('@/store/uiStore', () => ({
  useUiStore: (selector?: (state: { sidebarOpen: boolean }) => unknown) => {
    const state = {
      sidebarOpen: false,
      toggleSidebar: jest.fn(),
      setSidebarOpen: jest.fn(),
    };
    return selector ? selector(state) : state;
  },
}));

describe('Sidebar Component', () => {
  it('renders application title', () => {
    render(<Sidebar />);
    expect(screen.getByText('DataSonar')).toBeInTheDocument();
  });

  it('renders navigation links', () => {
    render(<Sidebar />);
    expect(screen.getByText('Pipelines')).toBeInTheDocument();
    expect(screen.getByText('Anomalies')).toBeInTheDocument();
  });
});
