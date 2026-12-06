import { Chess } from 'chess.js';

export interface OpeningEntry {
  eco: string;
  name: string;
  moves: string; // space-separated SAN sequence
}

/**
 * Rich ECO opening repertoire (A00 - E99) for accurate Book move detection
 * and opening identification — matching Chess.com's opening book experience.
 */
const RAW_OPENINGS: OpeningEntry[] = [
  // A00-A39: Flank Openings
  { eco: 'A00', name: 'Hungarian Opening', moves: 'g3' },
  { eco: 'A00', name: "Anderssen's Opening", moves: 'a3' },
  { eco: 'A00', name: 'Polish Opening', moves: 'b4' },
  { eco: 'A01', name: "Nimzo-Larsen Attack", moves: 'b3' },
  { eco: 'A01', name: "Nimzo-Larsen Attack: Modern Variation", moves: 'b3 e5 Bb2 Nc6' },
  { eco: 'A02', name: "Bird's Opening", moves: 'f4' },
  { eco: 'A03', name: "Bird's Opening: Dutch Variation", moves: 'f4 d5' },
  { eco: 'A04', name: 'Réti Opening', moves: 'Nf3' },
  { eco: 'A05', name: 'Réti Opening: King\'s Indian Attack', moves: 'Nf3 Nf6 g3' },
  { eco: 'A06', name: 'Réti Opening', moves: 'Nf3 d5' },
  { eco: 'A07', name: "King's Indian Attack", moves: 'Nf3 d5 g3' },
  { eco: 'A09', name: 'Réti Opening: Advance Variation', moves: 'Nf3 d5 c4 d4' },
  { eco: 'A10', name: 'English Opening', moves: 'c4' },
  { eco: 'A13', name: 'English Opening: Agincourt Defense', moves: 'c4 e6' },
  { eco: 'A15', name: 'English Opening: Anglo-Indian Defense', moves: 'c4 Nf6' },
  { eco: 'A16', name: 'English Opening: Anglo-Indian Defense', moves: 'c4 Nf6 Nc3' },
  { eco: 'A20', name: 'English Opening: King\'s English Variation', moves: 'c4 e5' },
  { eco: 'A21', name: 'English Opening: Reversed Sicilian', moves: 'c4 e5 Nc3' },
  { eco: 'A22', name: 'English Opening: Two Knights Variation', moves: 'c4 e5 Nc3 Nf6' },
  { eco: 'A25', name: 'English Opening: Closed System', moves: 'c4 e5 Nc3 Nc6 g3' },
  { eco: 'A28', name: 'English Opening: Four Knights System', moves: 'c4 e5 Nc3 Nf6 Nf3 Nc6' },
  { eco: 'A30', name: 'English Opening: Symmetrical Variation', moves: 'c4 c5' },
  { eco: 'A34', name: 'English Opening: Symmetrical, Three Knights', moves: 'c4 c5 Nc3 Nf6 Nf3' },

  // A40-A99: Queen's Pawn, Benoni, Dutch
  { eco: 'A40', name: "Queen's Pawn Opening", moves: 'd4' },
  { eco: 'A40', name: 'Modern Defense', moves: 'd4 g6' },
  { eco: 'A41', name: 'Old Indian Defense', moves: 'd4 d6' },
  { eco: 'A43', name: 'Old Benoni Defense', moves: 'd4 c5' },
  { eco: 'A45', name: 'Trompowsky Attack', moves: 'd4 Nf6 Bg5' },
  { eco: 'A45', name: 'Indian Game', moves: 'd4 Nf6' },
  { eco: 'A46', name: 'Torre Attack', moves: 'd4 Nf6 Nf3 e6 Bg5' },
  { eco: 'A48', name: 'London System', moves: 'd4 Nf6 Nf3 g6 Bf4' },
  { eco: 'A50', name: 'Indian Game: Normal Variation', moves: 'd4 Nf6 c4' },
  { eco: 'A52', name: 'Budapest Gambit', moves: 'd4 Nf6 c4 e5' },
  { eco: 'A56', name: 'Benoni Defense', moves: 'd4 Nf6 c4 c5 d5' },
  { eco: 'A57', name: 'Benko Gambit', moves: 'd4 Nf6 c4 c5 d5 b5' },
  { eco: 'A60', name: 'Modern Benoni', moves: 'd4 Nf6 c4 c5 d5 e6' },
  { eco: 'A80', name: 'Dutch Defense', moves: 'd4 f5' },
  { eco: 'A85', name: 'Dutch Defense: Classical Variation', moves: 'd4 f5 c4 Nf6 Nc3 e6' },
  { eco: 'A87', name: 'Dutch Defense: Leningrad Variation', moves: 'd4 f5 c4 Nf6 g3 g6 Bg2 Bg7 Nf3' },
  { eco: 'A90', name: 'Dutch Defense: Stonewall Variation', moves: 'd4 f5 c4 Nf6 g3 e6 Bg2 d5' },

  // B00-B19: Uncommon responses, Scandinavian, Alekhine, Pirc, Caro-Kann
  { eco: 'B00', name: "King's Pawn Opening", moves: 'e4' },
  { eco: 'B00', name: "Owen's Defense", moves: 'e4 b6' },
  { eco: 'B01', name: 'Scandinavian Defense', moves: 'e4 d5' },
  { eco: 'B01', name: 'Scandinavian Defense: Mieses-Kotrc Variation', moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5' },
  { eco: 'B01', name: 'Scandinavian Defense: Modern Variation', moves: 'e4 d5 exd5 Nf6' },
  { eco: 'B02', name: "Alekhine's Defense", moves: 'e4 Nf6' },
  { eco: 'B03', name: "Alekhine's Defense: Four Pawns Attack", moves: 'e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 f4' },
  { eco: 'B06', name: 'Modern Defense', moves: 'e4 g6 d4 Bg7' },
  { eco: 'B07', name: 'Pirc Defense', moves: 'e4 d6 d4 Nf6 Nc3' },
  { eco: 'B08', name: 'Pirc Defense: Classical System', moves: 'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7' },
  { eco: 'B09', name: 'Pirc Defense: Austrian Attack', moves: 'e4 d6 d4 Nf6 Nc3 g6 f4' },
  { eco: 'B10', name: 'Caro-Kann Defense', moves: 'e4 c6' },
  { eco: 'B10', name: 'Caro-Kann Defense: Two Knights Attack', moves: 'e4 c6 Nc3 d5 Nf3' },
  { eco: 'B12', name: 'Caro-Kann Defense', moves: 'e4 c6 d4 d5' },
  { eco: 'B12', name: 'Caro-Kann Defense: Advance Variation', moves: 'e4 c6 d4 d5 e5 Bf5' },
  { eco: 'B12', name: 'Caro-Kann Defense: Advance, Short Variation', moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2' },
  { eco: 'B12', name: 'Caro-Kann Defense: Fantasy Variation', moves: 'e4 c6 d4 d5 f3' },
  { eco: 'B13', name: 'Caro-Kann Defense: Exchange Variation', moves: 'e4 c6 d4 d5 exd5 cxd5' },
  { eco: 'B13', name: 'Caro-Kann Defense: Panov Attack', moves: 'e4 c6 d4 d5 exd5 cxd5 c4' },
  { eco: 'B14', name: 'Caro-Kann Defense: Panov-Botvinnik Attack', moves: 'e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6' },
  { eco: 'B15', name: 'Caro-Kann Defense: Tartakower Variation', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Nxf6+ exf6' },
  { eco: 'B17', name: 'Caro-Kann Defense: Karpov Variation', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7' },
  { eco: 'B18', name: 'Caro-Kann Defense: Classical Variation', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5' },
  { eco: 'B19', name: 'Caro-Kann Defense: Classical Main Line', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7' },

  // B20-B99: Sicilian Defense
  { eco: 'B20', name: 'Sicilian Defense', moves: 'e4 c5' },
  { eco: 'B21', name: 'Sicilian Defense: Smith-Morra Gambit', moves: 'e4 c5 d4 cxd4 c3' },
  { eco: 'B22', name: 'Sicilian Defense: Alapin Variation', moves: 'e4 c5 c3' },
  { eco: 'B22', name: 'Sicilian Defense: Alapin Variation', moves: 'e4 c5 c3 Nf6 e5 Nd5' },
  { eco: 'B22', name: 'Sicilian Defense: Alapin, Classical', moves: 'e4 c5 c3 d5 exd5 Qxd5 d4' },
  { eco: 'B23', name: 'Sicilian Defense: Closed', moves: 'e4 c5 Nc3' },
  { eco: 'B23', name: 'Sicilian Defense: Grand Prix Attack', moves: 'e4 c5 Nc3 Nc6 f4' },
  { eco: 'B27', name: 'Sicilian Defense: Open', moves: 'e4 c5 Nf3' },
  { eco: 'B27', name: 'Sicilian Defense: Hyperaccelerated Dragon', moves: 'e4 c5 Nf3 g6' },
  { eco: 'B30', name: 'Sicilian Defense: Old Sicilian', moves: 'e4 c5 Nf3 Nc6' },
  { eco: 'B30', name: 'Sicilian Defense: Rossolimo Variation', moves: 'e4 c5 Nf3 Nc6 Bb5' },
  { eco: 'B31', name: 'Sicilian Defense: Rossolimo, Fianchetto', moves: 'e4 c5 Nf3 Nc6 Bb5 g6' },
  { eco: 'B32', name: 'Sicilian Defense: Open', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4' },
  { eco: 'B33', name: 'Sicilian Defense: Sveshnikov Variation', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5' },
  { eco: 'B33', name: 'Sicilian Defense: Sveshnikov Main Line', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5' },
  { eco: 'B34', name: 'Sicilian Defense: Accelerated Dragon', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6' },
  { eco: 'B36', name: 'Sicilian Defense: Maroczy Bind', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 c4' },
  { eco: 'B40', name: 'Sicilian Defense: French Variation', moves: 'e4 c5 Nf3 e6' },
  { eco: 'B42', name: 'Sicilian Defense: Kan Variation', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6' },
  { eco: 'B45', name: 'Sicilian Defense: Taimanov Variation', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3' },
  { eco: 'B50', name: 'Sicilian Defense', moves: 'e4 c5 Nf3 d6' },
  { eco: 'B51', name: 'Sicilian Defense: Moscow Variation', moves: 'e4 c5 Nf3 d6 Bb5+' },
  { eco: 'B52', name: 'Sicilian Defense: Moscow Variation', moves: 'e4 c5 Nf3 d6 Bb5+ Bd7' },
  { eco: 'B54', name: 'Sicilian Defense: Open', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4' },
  { eco: 'B56', name: 'Sicilian Defense: Classical', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3' },
  { eco: 'B60', name: 'Sicilian Defense: Richter-Rauzer', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5' },
  { eco: 'B70', name: 'Sicilian Defense: Dragon Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6' },
  { eco: 'B76', name: 'Sicilian Defense: Dragon, Yugoslav Attack', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6' },
  { eco: 'B80', name: 'Sicilian Defense: Scheveningen Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6' },
  { eco: 'B80', name: 'Sicilian Defense: English Attack', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e6 f3' },
  { eco: 'B90', name: 'Sicilian Defense: Najdorf Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6' },
  { eco: 'B90', name: 'Sicilian Defense: Najdorf, English Attack', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3' },
  { eco: 'B92', name: 'Sicilian Defense: Najdorf, Opocensky', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2' },
  { eco: 'B96', name: 'Sicilian Defense: Najdorf, Bg5 Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4' },

  // C00-C19: French Defense
  { eco: 'C00', name: 'French Defense', moves: 'e4 e6' },
  { eco: 'C00', name: 'French Defense: Normal Variation', moves: 'e4 e6 d4 d5' },
  { eco: 'C01', name: 'French Defense: Exchange Variation', moves: 'e4 e6 d4 d5 exd5 exd5' },
  { eco: 'C02', name: 'French Defense: Advance Variation', moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3' },
  { eco: 'C03', name: 'French Defense: Tarrasch Variation', moves: 'e4 e6 d4 d5 Nd2' },
  { eco: 'C06', name: 'French Defense: Tarrasch, Closed', moves: 'e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7' },
  { eco: 'C10', name: 'French Defense: Rubinstein Variation', moves: 'e4 e6 d4 d5 Nc3 dxe4 Nxe4' },
  { eco: 'C11', name: 'French Defense: Classical Variation', moves: 'e4 e6 d4 d5 Nc3 Nf6' },
  { eco: 'C11', name: 'French Defense: Steinitz Variation', moves: 'e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3' },
  { eco: 'C15', name: 'French Defense: Winawer Variation', moves: 'e4 e6 d4 d5 Nc3 Bb4' },
  { eco: 'C18', name: 'French Defense: Winawer, Poisoned Pawn', moves: 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4' },

  // C20-C59: Open Games (King's Gambit, Vienna, Bishop's, Petrov, Philidor, Scotch, Italian)
  { eco: 'C20', name: "King's Pawn Game", moves: 'e4 e5' },
  { eco: 'C23', name: "Bishop's Opening", moves: 'e4 e5 Bc4' },
  { eco: 'C25', name: 'Vienna Game', moves: 'e4 e5 Nc3' },
  { eco: 'C26', name: 'Vienna Game: Falkbeer Variation', moves: 'e4 e5 Nc3 Nf6' },
  { eco: 'C27', name: 'Vienna Game: Frankenstein-Dracula', moves: 'e4 e5 Nc3 Nf6 Bc4 Nxe4' },
  { eco: 'C29', name: 'Vienna Gambit', moves: 'e4 e5 Nc3 Nf6 f4' },
  { eco: 'C30', name: "King's Gambit", moves: 'e4 e5 f4' },
  { eco: 'C33', name: "King's Gambit Accepted", moves: 'e4 e5 f4 exf4' },
  { eco: 'C36', name: "King's Gambit Accepted: Modern Defense", moves: 'e4 e5 f4 exf4 Nf3 d5' },
  { eco: 'C40', name: "King's Knight Opening", moves: 'e4 e5 Nf3' },
  { eco: 'C41', name: 'Philidor Defense', moves: 'e4 e5 Nf3 d6' },
  { eco: 'C42', name: "Petrov's Defense", moves: 'e4 e5 Nf3 Nf6' },
  { eco: 'C42', name: "Petrov's Defense: Classical Attack", moves: 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4' },
  { eco: 'C42', name: "Petrov's Defense: Stafford Gambit", moves: 'e4 e5 Nf3 Nf6 Nxe5 Nc6' },
  { eco: 'C44', name: "King's Knight Opening", moves: 'e4 e5 Nf3 Nc6' },
  { eco: 'C44', name: 'Ponziani Opening', moves: 'e4 e5 Nf3 Nc6 c3' },
  { eco: 'C44', name: 'Scotch Game', moves: 'e4 e5 Nf3 Nc6 d4' },
  { eco: 'C45', name: 'Scotch Game', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4' },
  { eco: 'C45', name: 'Scotch Game: Classical Variation', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5' },
  { eco: 'C45', name: 'Scotch Game: Schmidt Variation', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6' },
  { eco: 'C46', name: 'Three Knights Opening', moves: 'e4 e5 Nf3 Nc6 Nc3' },
  { eco: 'C47', name: 'Four Knights Game', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6' },
  { eco: 'C47', name: 'Four Knights Game: Scotch Variation', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 d4' },
  { eco: 'C48', name: 'Four Knights Game: Spanish Variation', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5' },
  { eco: 'C50', name: 'Italian Game', moves: 'e4 e5 Nf3 Nc6 Bc4' },
  { eco: 'C50', name: 'Italian Game: Giuoco Piano', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5' },
  { eco: 'C50', name: 'Italian Game: Giuoco Pianissimo', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6' },
  { eco: 'C51', name: 'Evans Gambit', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4' },
  { eco: 'C53', name: 'Italian Game: Classical Variation', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4' },
  { eco: 'C54', name: 'Italian Game: Giuoco Piano, Main Line', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O' },
  { eco: 'C55', name: 'Italian Game: Two Knights Defense', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6' },
  { eco: 'C57', name: 'Italian Game: Fried Liver / Knight Attack', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5' },
  { eco: 'C58', name: 'Italian Game: Two Knights, Polerio Defense', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5' },

  // C60-C99: Ruy Lopez (Spanish Game)
  { eco: 'C60', name: 'Ruy Lopez', moves: 'e4 e5 Nf3 Nc6 Bb5' },
  { eco: 'C63', name: 'Ruy Lopez: Schliemann Defense', moves: 'e4 e5 Nf3 Nc6 Bb5 f5' },
  { eco: 'C65', name: 'Ruy Lopez: Berlin Defense', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6' },
  { eco: 'C65', name: 'Ruy Lopez: Berlin, Anti-Berlin', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 d3' },
  { eco: 'C67', name: 'Ruy Lopez: Berlin Endgame', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8' },
  { eco: 'C68', name: 'Ruy Lopez: Exchange Variation', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6' },
  { eco: 'C70', name: 'Ruy Lopez: Morphy Defense', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4' },
  { eco: 'C78', name: 'Ruy Lopez: Morphy Defense, Arkhangelsk', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O b5 Bb3' },
  { eco: 'C80', name: 'Ruy Lopez: Open Variation', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4' },
  { eco: 'C84', name: 'Ruy Lopez: Closed Variation', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7' },
  { eco: 'C88', name: 'Ruy Lopez: Closed, Anti-Marshall', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O a4' },
  { eco: 'C89', name: 'Ruy Lopez: Marshall Attack', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5' },
  { eco: 'C92', name: 'Ruy Lopez: Closed, Main Line', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3' },

  // D00-D69: Queen's Pawn, London, Slav, QGA, QGD
  { eco: 'D00', name: "Queen's Pawn Game", moves: 'd4 d5' },
  { eco: 'D00', name: 'London System', moves: 'd4 d5 Bf4' },
  { eco: 'D00', name: 'Jobava London System', moves: 'd4 d5 Nc3 Nf6 Bf4' },
  { eco: 'D02', name: 'London System', moves: 'd4 d5 Nf3 Nf6 Bf4' },
  { eco: 'D02', name: 'London System: Main Line', moves: 'd4 d5 Nf3 Nf6 Bf4 e6 e3 c5 c3 Nc6 Nbd2' },
  { eco: 'D06', name: "Queen's Gambit", moves: 'd4 d5 c4' },
  { eco: 'D07', name: "Queen's Gambit Declined: Chigorin Defense", moves: 'd4 d5 c4 Nc6' },
  { eco: 'D08', name: 'Albin Countergambit', moves: 'd4 d5 c4 e5' },
  { eco: 'D10', name: 'Slav Defense', moves: 'd4 d5 c4 c6' },
  { eco: 'D11', name: 'Slav Defense: Modern Line', moves: 'd4 d5 c4 c6 Nf3 Nf6' },
  { eco: 'D12', name: 'Slav Defense: Quiet Variation', moves: 'd4 d5 c4 c6 Nf3 Nf6 e3 Bf5' },
  { eco: 'D13', name: 'Slav Defense: Exchange Variation', moves: 'd4 d5 c4 c6 Nf3 Nf6 cxd5 cxd5' },
  { eco: 'D15', name: 'Slav Defense: Three Knights', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3' },
  { eco: 'D17', name: 'Slav Defense: Czech Variation', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5' },
  { eco: 'D20', name: "Queen's Gambit Accepted", moves: 'd4 d5 c4 dxc4' },
  { eco: 'D26', name: "Queen's Gambit Accepted: Classical", moves: 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O' },
  { eco: 'D30', name: "Queen's Gambit Declined", moves: 'd4 d5 c4 e6' },
  { eco: 'D31', name: "Queen's Gambit Declined: Semi-Slav", moves: 'd4 d5 c4 e6 Nc3 c6' },
  { eco: 'D32', name: 'Tarrasch Defense', moves: 'd4 d5 c4 e6 Nc3 c5' },
  { eco: 'D35', name: "Queen's Gambit Declined: Exchange Variation", moves: 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5' },
  { eco: 'D37', name: "Queen's Gambit Declined", moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3' },
  { eco: 'D37', name: "Queen's Gambit Declined: Harrwitz Attack", moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bf4' },
  { eco: 'D38', name: "Queen's Gambit Declined: Ragozin Defense", moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 Bb4' },
  { eco: 'D43', name: 'Semi-Slav Defense', moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 c6' },
  { eco: 'D45', name: 'Semi-Slav Defense: Main Line', moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 c6 e3 Nbd7' },
  { eco: 'D52', name: "Queen's Gambit Declined: Cambridge Springs", moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 e3 c6 Nf3 Qa5' },
  { eco: 'D53', name: "Queen's Gambit Declined: Orthodox Defense", moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7' },

  // D70-D99: Grünfeld Defense
  { eco: 'D70', name: 'Neo-Grünfeld Defense', moves: 'd4 Nf6 c4 g6 g3 d5' },
  { eco: 'D80', name: 'Grünfeld Defense', moves: 'd4 Nf6 c4 g6 Nc3 d5' },
  { eco: 'D85', name: 'Grünfeld Defense: Exchange Variation', moves: 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7' },
  { eco: 'D97', name: 'Grünfeld Defense: Russian System', moves: 'd4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 Qb3' },

  // E00-E99: Catalan, Nimzo-Indian, Queen's Indian, Bogo-Indian, King's Indian
  { eco: 'E00', name: 'Catalan Opening', moves: 'd4 Nf6 c4 e6 g3' },
  { eco: 'E04', name: 'Catalan Opening: Open Defense', moves: 'd4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3' },
  { eco: 'E06', name: 'Catalan Opening: Closed Variation', moves: 'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O' },
  { eco: 'E11', name: 'Bogo-Indian Defense', moves: 'd4 Nf6 c4 e6 Nf3 Bb4+' },
  { eco: 'E12', name: "Queen's Indian Defense", moves: 'd4 Nf6 c4 e6 Nf3 b6' },
  { eco: 'E15', name: "Queen's Indian Defense: Fianchetto", moves: 'd4 Nf6 c4 e6 Nf3 b6 g3 Ba6' },
  { eco: 'E20', name: 'Nimzo-Indian Defense', moves: 'd4 Nf6 c4 e6 Nc3 Bb4' },
  { eco: 'E21', name: 'Nimzo-Indian Defense: Three Knights', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 Nf3' },
  { eco: 'E24', name: 'Nimzo-Indian Defense: Sämisch Variation', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 a3 Bxc3+ bxc3' },
  { eco: 'E32', name: 'Nimzo-Indian Defense: Classical Variation', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2' },
  { eco: 'E46', name: 'Nimzo-Indian Defense: Rubinstein System', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O' },
  { eco: 'E60', name: "King's Indian Defense", moves: 'd4 Nf6 c4 g6' },
  { eco: 'E61', name: "King's Indian Defense", moves: 'd4 Nf6 c4 g6 Nc3 Bg7' },
  { eco: 'E62', name: "King's Indian Defense: Fianchetto Variation", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 Nf3 d6 g3 O-O Bg2' },
  { eco: 'E70', name: "King's Indian Defense: Normal Variation", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6' },
  { eco: 'E73', name: "King's Indian Defense: Averbakh System", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5' },
  { eco: 'E76', name: "King's Indian Defense: Four Pawns Attack", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4' },
  { eco: 'E80', name: "King's Indian Defense: Sämisch Variation", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3' },
  { eco: 'E90', name: "King's Indian Defense: Classical Variation", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5' },
  // Extra high-frequency modern & tactical gambits / systems
  { eco: 'A00', name: 'Grob Opening', moves: 'g4' },
  { eco: 'A00', name: 'Van Geet Opening', moves: 'Nc3' },
  { eco: 'A06', name: 'Réti Opening: Tennison Gambit', moves: 'Nf3 d5 e4' },
  { eco: 'A40', name: 'Englund Gambit', moves: 'd4 e5' },
  { eco: 'A40', name: 'Englund Gambit: Main Line', moves: 'd4 e5 dxe5 Nc6 Nf3 Qe7' },
  { eco: 'A45', name: 'London System: Indian', moves: 'd4 Nf6 Bf4' },
  { eco: 'A46', name: 'Indian Game: Knights Variation', moves: 'd4 Nf6 Nf3 e6' },
  { eco: 'A53', name: 'Old Indian Defense', moves: 'd4 Nf6 c4 d6' },
  { eco: 'A65', name: 'Modern Benoni: Main Line', moves: 'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6' },
  { eco: 'B01', name: 'Scandinavian Defense: Portuguese Variation', moves: 'e4 d5 exd5 Nf6 d4 Bg4' },
  { eco: 'B01', name: 'Scandinavian Defense: Icelandic-Palme Gambit', moves: 'e4 d5 exd5 Nf6 c4 e6' },
  { eco: 'B06', name: 'Hippopotamus Defense', moves: 'e4 g6 d4 Bg7 Nc3 d6 Nf3 a6 Be2 b6' },
  { eco: 'B12', name: 'Caro-Kann Defense: Tal Variation', moves: 'e4 c6 d4 d5 e5 Bf5 h4' },
  { eco: 'B12', name: 'Caro-Kann Defense: Advance, Botvinnik-Carls', moves: 'e4 c6 d4 d5 e5 c5' },
  { eco: 'B20', name: 'Sicilian Defense: Wing Gambit', moves: 'e4 c5 b4' },
  { eco: 'B20', name: 'Sicilian Defense: Bowdler Attack', moves: 'e4 c5 Bc4' },
  { eco: 'B23', name: 'Sicilian Defense: Closed, Chameleon', moves: 'e4 c5 Nc3 Nc6 Nge2' },
  { eco: 'B32', name: 'Sicilian Defense: Kalashnikov Variation', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb5 d6' },
  { eco: 'B32', name: 'Sicilian Defense: Löwenthal Variation', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5' },
  { eco: 'B40', name: 'Sicilian Defense: Pin Variation', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 Nc3 Bb4' },
  { eco: 'B45', name: 'Sicilian Defense: Four Knights Variation', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6' },
  { eco: 'B50', name: 'Sicilian Defense: Delayed Alapin', moves: 'e4 c5 Nf3 d6 c3' },
  { eco: 'C00', name: 'French Defense: Knight Variation', moves: 'e4 e6 Nf3 d5' },
  { eco: 'C00', name: 'French Defense: King\'s Indian Attack', moves: 'e4 e6 d3 d5 Nd2' },
  { eco: 'C11', name: 'French Defense: Burn Variation', moves: 'e4 e6 d4 d5 Nc3 Nf6 Bg5 dxe4' },
  { eco: 'C14', name: 'French Defense: Classical, Rubinstein', moves: 'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7' },
  { eco: 'C21', name: 'Center Game', moves: 'e4 e5 d4 exd4' },
  { eco: 'C21', name: 'Danish Gambit', moves: 'e4 e5 d4 exd4 c3' },
  { eco: 'C21', name: 'Danish Gambit Accepted', moves: 'e4 e5 d4 exd4 c3 dxc3 Bc4 cxb2 Bxb2' },
  { eco: 'C24', name: 'Bishop\'s Opening: Berlin Defense', moves: 'e4 e5 Bc4 Nf6' },
  { eco: 'C25', name: 'Vienna Game: Max Lange Defense', moves: 'e4 e5 Nc3 Nc6' },
  { eco: 'C26', name: 'Vienna Game: Mieses Variation', moves: 'e4 e5 Nc3 Nf6 g3' },
  { eco: 'C28', name: 'Vienna Game: Stanley Variation', moves: 'e4 e5 Nc3 Nf6 Bc4 Nc6' },
  { eco: 'C30', name: "King's Gambit Declined: Classical", moves: 'e4 e5 f4 Bc5' },
  { eco: 'C31', name: "King's Gambit Declined: Falkbeer Countergambit", moves: 'e4 e5 f4 d5' },
  { eco: 'C40', name: 'Latvian Gambit', moves: 'e4 e5 Nf3 f5' },
  { eco: 'C40', name: 'Elephant Gambit', moves: 'e4 e5 Nf3 d5' },
  { eco: 'C44', name: 'Scotch Gambit', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Bc4' },
  { eco: 'C47', name: 'Four Knights Game: Halloween Gambit', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Nxe5' },
  { eco: 'C49', name: 'Four Knights Game: Double Ruy Lopez', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4' },
  { eco: 'C50', name: 'Italian Game: Blackburne Shilling Gambit', moves: 'e4 e5 Nf3 Nc6 Bc4 Nd4' },
  { eco: 'C50', name: 'Italian Game: Hungarian Defense', moves: 'e4 e5 Nf3 Nc6 Bc4 Be7' },
  { eco: 'C55', name: 'Italian Game: Two Knights, Modern Bishop', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3' },
  { eco: 'C57', name: 'Italian Game: Traxler Counterattack', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5' },
  { eco: 'C57', name: 'Italian Game: Fried Liver Attack', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7' },
  { eco: 'C62', name: 'Ruy Lopez: Old Steinitz Defense', moves: 'e4 e5 Nf3 Nc6 Bb5 d6' },
  { eco: 'C64', name: 'Ruy Lopez: Classical Defense', moves: 'e4 e5 Nf3 Nc6 Bb5 Bc5' },
  { eco: 'C65', name: 'Ruy Lopez: Berlin, Rio Gambit Accepted', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4' },
  { eco: 'C77', name: 'Ruy Lopez: Morphy Defense, Anderssen', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 d3' },
  { eco: 'C78', name: 'Ruy Lopez: Morphy Defense, Modern Steinitz', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6' },
  { eco: 'D00', name: 'Blackmar-Diemer Gambit', moves: 'd4 d5 e4 dxe4 Nc3' },
  { eco: 'D00', name: 'Stonewall Attack', moves: 'd4 d5 e3 Nf6 Bd3 e6 f4' },
  { eco: 'D04', name: 'Colle System', moves: 'd4 d5 Nf3 Nf6 e3 e6 Bd3' },
  { eco: 'D05', name: 'Colle-Zukertort System', moves: 'd4 d5 Nf3 Nf6 e3 e6 Bd3 c5 b3' },
  { eco: 'D30', name: "Queen's Gambit Declined: Vienna Variation", moves: 'd4 d5 c4 e6 Nf3 Nf6 Nc3 dxc4' },
  { eco: 'D40', name: 'Semi-Tarrasch Defense', moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 c5' },
  { eco: 'D46', name: 'Semi-Slav Defense: Chigorin / Main', moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 c6 e3 Nbd7 Bd3' },
  { eco: 'D55', name: "Queen's Gambit Declined: Neo-Orthodox", moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6' },
  { eco: 'E11', name: 'Bogo-Indian Defense: Grünfeld Variation', moves: 'd4 Nf6 c4 e6 Nf3 Bb4+ Nbd2' },
  { eco: 'E20', name: 'Nimzo-Indian Defense: Kmoch Variation', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 f3' },
  { eco: 'E41', name: 'Nimzo-Indian Defense: Hübner Variation', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 e3 c5 Bd3 Nc6 Nf3 Bxc3+' },
  { eco: 'E60', name: "King's Indian Defense: Normal", moves: 'd4 Nf6 c4 g6 Nf3 Bg7 g3' },
  { eco: 'E91', name: "King's Indian Defense: Classical", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2' },
];

export interface BookInfo {
  eco: string;
  name: string;
}

// Position lookup map: normalized FEN (board + turn + castling) -> BookInfo
let positionBookMap: Map<string, BookInfo> | null = null;
// Prefix lookup map: space-joined SAN moves -> BookInfo
let prefixBookMap: Map<string, BookInfo> | null = null;

function normalizeFenKey(fen: string): string {
  const parts = fen.split(' ');
  return `${parts[0]} ${parts[1]} ${parts[2]}`;
}

function initOpeningBook(): void {
  if (positionBookMap && prefixBookMap) return;
  positionBookMap = new Map();
  prefixBookMap = new Map();

  for (const entry of RAW_OPENINGS) {
    const chess = new Chess();
    const tokens = entry.moves.trim().split(/\s+/);
    const played: string[] = [];
    let valid = true;

    for (const san of tokens) {
      try {
        const res = chess.move(san);
        if (!res) {
          valid = false;
          break;
        }
        played.push(res.san);
        const fenKey = normalizeFenKey(chess.fen());
        const prefixKey = played.join(' ');
        // Keep the most specific (latest / longest) name for leaf positions,
        // and only fill intermediate positions if not already defined
        if (played.length === tokens.length) {
          positionBookMap.set(fenKey, { eco: entry.eco, name: entry.name });
          prefixBookMap.set(prefixKey, { eco: entry.eco, name: entry.name });
        } else {
          if (!positionBookMap.has(fenKey)) {
            positionBookMap.set(fenKey, { eco: entry.eco, name: entry.name });
          }
          if (!prefixBookMap.has(prefixKey)) {
            prefixBookMap.set(prefixKey, { eco: entry.eco, name: entry.name });
          }
        }
      } catch {
        valid = false;
        break;
      }
    }

    if (!valid) {
      // Ignore any typo gracefully
    }
  }
}

export function lookupOpeningByFen(fen: string): BookInfo | null {
  initOpeningBook();
  return positionBookMap?.get(normalizeFenKey(fen)) ?? null;
}

export function lookupOpeningByMoves(sanHistory: string[]): BookInfo | null {
  initOpeningBook();
  if (!prefixBookMap || sanHistory.length === 0) return null;
  const key = sanHistory.join(' ');
  return prefixBookMap.get(key) ?? null;
}

/**
 * Find the deepest known opening name across the entire game's moves.
 */
export function detectGameOpening(
  fens: string[],
  fallbackEco?: string,
  fallbackName?: string
): BookInfo {
  initOpeningBook();
  let best: BookInfo | null = null;
  const maxCheck = Math.min(fens.length, 28);
  for (let i = 0; i < maxCheck; i++) {
    const hit = lookupOpeningByFen(fens[i]);
    if (hit) {
      best = hit;
    }
  }
  if (best) return best;
  return {
    eco: fallbackEco || '',
    name: fallbackName || 'Custom / Unclassified Opening',
  };
}

/**
 * Parse Chess.com ECO URL slug into a readable opening name.
 * e.g. "https://www.chess.com/openings/Sicilian-Defense-Najdorf-Variation-6.Bg5" -> "Sicilian Defense: Najdorf Variation"
 */
export function parseEcoUrlName(ecoUrl?: string): string | undefined {
  if (!ecoUrl) return undefined;
  const match = ecoUrl.match(/\/openings\/([^?#]+)/);
  if (!match) return undefined;
  const slug = decodeURIComponent(match[1])
    .replace(/-\d+\..*$/, '') // strip trailing move sequences like -6.Bg5
    .replace(/-/g, ' ')
    .trim();
  return slug || undefined;
}

const VI_OPENING_REPLACEMENTS: Array<[RegExp, string]> = [
  [/^Sicilian Defense/i, 'Phòng thủ Sicilia'],
  [/^French Defense/i, 'Phòng thủ Pháp'],
  [/^Caro-Kann Defense/i, 'Phòng thủ Caro-Kann'],
  [/^Scandinavian Defense/i, 'Phòng thủ Scandinavia'],
  [/^Pirc Defense/i, 'Phòng thủ Pirc'],
  [/^Modern Defense/i, 'Phòng thủ Hiện đại'],
  [/^Alekhine'?s Defense/i, 'Phòng thủ Alekhine'],
  [/^Philidor Defense/i, 'Phòng thủ Philidor'],
  [/^Petrov'?s Defense/i, 'Phòng thủ Petrov'],
  [/^Dutch Defense/i, 'Phòng thủ Hà Lan'],
  [/^Slav Defense/i, 'Phòng thủ Slav'],
  [/^Semi-Slav Defense/i, 'Phòng thủ Bán Slav'],
  [/^Grünfeld Defense/i, 'Phòng thủ Grünfeld'],
  [/^Nimzo-Indian Defense/i, 'Phòng thủ Nimzo-Ấn Độ'],
  [/^King'?s Indian Defense/i, 'Phòng thủ Ấn Độ Vua'],
  [/^Queen'?s Indian Defense/i, 'Phòng thủ Ấn Độ Hậu'],
  [/^Bogo-Indian Defense/i, 'Phòng thủ Bogo-Ấn Độ'],
  [/^Old Indian Defense/i, 'Phòng thủ Ấn Độ Cổ'],
  [/^Benoni Defense/i, 'Phòng thủ Benoni'],
  [/^Modern Benoni/i, 'Benoni Hiện đại'],
  [/^Queen'?s Gambit Declined/i, 'Gambit Hậu Từ Chối'],
  [/^Queen'?s Gambit Accepted/i, 'Gambit Hậu Chấp Nhận'],
  [/^Queen'?s Gambit/i, 'Gambit Hậu'],
  [/^King'?s Gambit Accepted/i, 'Gambit Vua Chấp Nhận'],
  [/^King'?s Gambit Declined/i, 'Gambit Vua Từ Chối'],
  [/^King'?s Gambit/i, 'Gambit Vua'],
  [/^Italian Game/i, 'Khai cuộc Ý (Italian)'],
  [/^Ruy Lopez/i, 'Khai cuộc Tây Ban Nha (Ruy Lopez)'],
  [/^Scotch Game/i, 'Khai cuộc Scotland (Scotch)'],
  [/^Four Knights Game/i, 'Khai cuộc Tứ Mã'],
  [/^Three Knights Opening/i, 'Khai cuộc Tam Mã'],
  [/^Vienna Game/i, 'Khai cuộc Vienna'],
  [/^English Opening/i, 'Khai cuộc Anh (English)'],
  [/^Réti Opening/i, 'Khai cuộc Réti'],
  [/^London System/i, 'Hệ thống London'],
  [/^Jobava London System/i, 'Hệ thống Jobava London'],
  [/^Catalan Opening/i, 'Khai cuộc Catalan'],
  [/^King'?s Pawn Opening/i, 'Khai cuộc Tốt Vua'],
  [/^King'?s Pawn Game/i, 'Khai cuộc Tốt Vua'],
  [/^Queen'?s Pawn Opening/i, 'Khai cuộc Tốt Hậu'],
  [/^Queen'?s Pawn Game/i, 'Khai cuộc Tốt Hậu'],
  [/^Bishop'?s Opening/i, 'Khai cuộc Tượng'],
  [/^Bird'?s Opening/i, 'Khai cuộc Bird'],
];

export function translateOpeningName(name: string, lang: 'vi' | 'en'): string {
  if (lang === 'en' || !name) return name;
  for (const [pattern, viLabel] of VI_OPENING_REPLACEMENTS) {
    if (pattern.test(name)) {
      return name.replace(pattern, viLabel);
    }
  }
  return name;
}
