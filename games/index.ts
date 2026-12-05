import { registerGame, getGameDefinition, getAllGameDefinitions } from "./registry";
import { Rami3DEngine } from "./rami3d/engine";
import { Domino3DEngine } from "./domino3d/engine";
import { Hez23DEngine } from "./hez23d/engine";
import { Qasr3DEngine } from "./qasr3d/engine";
import { Ronda3DEngine } from "./ronda3d/engine";
import { Qafila3DEngine } from "./qafila3d/engine";
import { TaxiFare3DEngine } from "./taxifare3d/engine";
import { Simsar3DEngine } from "./simsar3d/engine";
import { Ksida3DEngine } from "./ksida3d/engine";
import { DiibCardsEngine } from "./diib-cards/engine";
import { Carbon3DEngine } from "./carbon3d/engine";
import { Dib3DEngine } from "./dib3d/engine";
import { GhammadaEngine } from "./ghammada/engine";
import { DibEngine } from "./dib/engine";
import { IntrusEngine } from "./intrus/engine";
import { ChkonFinaEngine } from "./chkon-fina/engine";
import { MettelhaEngine } from "./mettelha/engine";
import { Mamnou3Engine } from "./mamnou3/engine";
import { MissionSirriyaEngine } from "./mission-sirriya/engine";

// Register all production games
registerGame(Rami3DEngine);
registerGame(Domino3DEngine);
registerGame(Hez23DEngine);
registerGame(Qasr3DEngine);
registerGame(Ronda3DEngine);
registerGame(Qafila3DEngine);
registerGame(TaxiFare3DEngine);
registerGame(Simsar3DEngine);
registerGame(Ksida3DEngine);
registerGame(DiibCardsEngine);
registerGame(Carbon3DEngine);
registerGame(Dib3DEngine);
registerGame(GhammadaEngine);
registerGame(DibEngine);
registerGame(IntrusEngine);
registerGame(ChkonFinaEngine);
registerGame(Mamnou3Engine);
registerGame(MettelhaEngine);
registerGame(MissionSirriyaEngine);

export {
  getGameDefinition,
  getAllGameDefinitions,
  Rami3DEngine,
  Domino3DEngine,
  Hez23DEngine,
  Qasr3DEngine,
  Ronda3DEngine,
  Qafila3DEngine,
  TaxiFare3DEngine,
  Simsar3DEngine,
  Ksida3DEngine,
  DiibCardsEngine,
  Carbon3DEngine,
  Dib3DEngine,
  GhammadaEngine,
  DibEngine,
  IntrusEngine,
  ChkonFinaEngine,
  MettelhaEngine,
  Mamnou3Engine,
  MissionSirriyaEngine,
};

