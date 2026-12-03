import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Dashboard } from './Dashboard';
import { mockDashboardRepository } from './data/mockData';
import './styles.css';

createRoot(document.getElementById('root')!).render(<StrictMode><Dashboard repository={mockDashboardRepository} /></StrictMode>);
