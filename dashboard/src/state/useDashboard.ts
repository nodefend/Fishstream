import { useEffect, useReducer, useState } from 'react';
import type { DashboardRepository, DashboardState } from '../types';
import { createDashboardState, dashboardReducer } from '../model/dashboardModel';

export function useDashboard(repository: DashboardRepository) {
  const [state, dispatch] = useReducer((current: DashboardState | null, action: Parameters<typeof dashboardReducer>[1] | { type: 'loaded'; state: DashboardState }) => action.type === 'loaded' ? action.state : current ? dashboardReducer(current, action) : current, null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    repository.loadProfiles().then((snapshots) => { if (active) dispatch({ type: 'loaded', state: createDashboardState(snapshots) }); })
      .catch(() => { if (active) setError('Chưa tải được dữ liệu. Bạn thử tải lại trang nhé.'); });
    return () => { active = false; };
  }, [repository]);
  return { state, dispatch, error };
}
