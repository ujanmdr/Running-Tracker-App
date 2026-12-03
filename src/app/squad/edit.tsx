import React from 'react';
import { SquadForm } from '../../components/SquadForm';
import { Loading } from '../../components/ui';
import { useMySquad } from '../../lib/api';

export default function EditSquad() {
  const q = useMySquad();
  if (!q.data) return <Loading />;
  return <SquadForm existing={q.data.squad} />;
}
