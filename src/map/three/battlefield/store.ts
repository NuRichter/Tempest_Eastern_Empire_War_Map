import { create } from 'zustand';

export interface FieldPerson { id: string; name: string; faction: string }

/** What the battlefield view shows and accepts, shared with its panel. */
export interface BattlefieldState {
  phase: 'atlas' | 'diving' | 'field';
  /** Place whose field is shown (dataset id), or null for open country. */
  placeId: string | null;
  people: FieldPerson[];
  focus: string | null;
  strength: { empire: number; allied: number };
  /** Soldiers one drawn figure stands for. */
  ratio: number;
  /** Camera height above the ground, metres. */
  altitude: number;
  /** Commands from the panel, consumed by the 3D view. */
  command: { type: 'dive' } | { type: 'leave' } | { type: 'person'; id: string } | { type: 'view'; view: 'overview' | 'line' } | null;
}

export const useBattlefield = create<BattlefieldState>(() => ({ phase: 'atlas', placeId: null, people: [], focus: null, strength: { empire: 0, allied: 0 }, ratio: 1, altitude: 0, command: null }));
export const commandField = (command: BattlefieldState['command']) => useBattlefield.setState({ command });
