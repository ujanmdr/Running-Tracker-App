import React from 'react';
import { RunRow } from '../components/RunRow';
import { Card, Empty, Loading, Screen } from '../components/ui';
import { useMe, useMyRuns } from '../lib/api';

export default function History() {
  const runs = useMyRuns(200);
  const me = useMe();
  const units = me.data?.profile.units ?? 'km';
  return (
    <Screen>
      {runs.isLoading ? <Loading /> : runs.data && runs.data.length ? (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {runs.data.map((r) => <RunRow key={r.id} run={r} units={units} />)}
        </Card>
      ) : (
        <Empty title="No runs yet" body="Your runs and their route maps will show up here." />
      )}
    </Screen>
  );
}
