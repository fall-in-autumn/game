import type { CharacterAppearance, GameMode, MatchConfig, StageId } from './types';

export type ClassroomRole = 'solo' | 'teacher' | 'student';
export type TeacherPlayMode = 'spectator' | 'player';
export type RoomStatus = 'waiting' | 'playing' | 'round_result' | 'podium';

export interface RoomMember {
  clientId: string;
  nickname: string;
  role: 'teacher' | 'student';
  appearance: CharacterAppearance;
  teamId: number | null;
  connected: boolean;
  lastSeenMs?: number;
  eliminated: boolean;
  cumulativeScore: number;
  roundScore: number;
  finished: boolean;
  finishTimeMs: number | null;
}

export interface RoomMatchSettings extends MatchConfig {
  teacherMode: TeacherPlayMode;
  fillWithBots: boolean;
}

export interface AuthoritativeParticipantResult {
  id: string;
  name: string;
  teamId: number | null;
  eliminated: boolean;
  roundRank: number;
  roundScore: number;
  cumulativeScore: number;
  finished: boolean;
  finishTimeMs: number | null;
  grabbedCrown: boolean;
}

export interface AuthoritativeTeamStanding {
  teamId: number;
  name: string;
  hex: string;
  roundScore: number;
  cumulativeScore: number;
  aliveCount: number;
  eliminated: boolean;
}

export interface AuthoritativeRoundResult {
  roomCode: string;
  roundSeq: number;
  roundIndex: number;
  totalRounds: number;
  stageId: StageId;
  mode: GameMode;
  isFinalRound: boolean;
  winnerName: string;
  winnerTeamId: number | null;
  participants: AuthoritativeParticipantResult[];
  teamStandings: AuthoritativeTeamStanding[];
}

export interface RoomSnapshot {
  roomCode: string;
  hostClientId: string;
  status: RoomStatus;
  settings: RoomMatchSettings;
  playlist: StageId[];
  currentRoundIdx: number;
  matchSeed: number;
  latestResultId?: string;
  members: RoomMember[];
}

export interface RemoteRunnerMotion {
  clientId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  grounded: boolean;
  diving: boolean;
  tumbling: boolean;
  finished: boolean;
  eliminated: boolean;
  roundScore: number;
  finishTimeMs: number | null;
}

export type RoomSyncSignal =
  | { kind: 'round_go'; roundIdx: number }
  | { kind: 'quiz_section_advance'; roundIdx: number; sectionIdx: number }
  | { kind: 'quiz_section_go'; roundIdx: number; sectionIdx: number };

export type ClientToServerMessage =
  | {
      type: 'room:create';
      nickname: string;
      appearance: CharacterAppearance;
      settings: RoomMatchSettings;
    }
  | {
      type: 'room:join';
      roomCode: string;
      nickname: string;
      appearance: CharacterAppearance;
    }
  | {
      type: 'room:leave';
    }
  | {
      type: 'room:update_profile';
      nickname: string;
      appearance: CharacterAppearance;
    }
  | {
      type: 'room:update_settings';
      settings: RoomMatchSettings;
    }
  | {
      type: 'room:kick';
      targetClientId: string;
    }
  | {
      type: 'room:start_game';
    }
  | {
      type: 'room:next_round';
    }
  | {
      type: 'room:show_podium';
    }
  | {
      type: 'room:return_waiting';
    }
  | {
      type: 'player:motion';
      motion: Omit<RemoteRunnerMotion, 'clientId'>;
    }
  | {
      type: 'room:round_finished';
      roundIdx: number;
    };

export type ServerToClientMessage =
  | {
      type: 'room:joined';
      clientId: string;
      room: RoomSnapshot;
    }
  | {
      type: 'room:state';
      room: RoomSnapshot;
    }
  | {
      type: 'room:error';
      message: string;
    }
  | {
      type: 'room:closed';
      reason: string;
    }
  | {
      type: 'room:kicked';
      reason: string;
    }
  | {
      type: 'room:game_start';
      room: RoomSnapshot;
    }
  | {
      type: 'room:round_advance';
      room: RoomSnapshot;
    }
  | {
      type: 'room:podium_open';
      room: RoomSnapshot;
    }
  | {
      type: 'room:motions';
      motions: RemoteRunnerMotion[];
    };
