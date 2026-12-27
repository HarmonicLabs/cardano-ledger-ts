import { readFileSync } from "fs";
import { join } from "path";
import { blake2b_224 } from "@harmoniclabs/crypto";
import { Cbor, CborArray, CborBytes, CborMap, CborTag, CborUInt } from "@harmoniclabs/cbor";
import { Signature } from "../../../../hashes";
import { VKey } from "../../../../tx/TxWitnessSet/VKey";
import { VKeyWitness } from "../../../../tx/TxWitnessSet/VKeyWitness";
import { Tx } from "../../../../tx/Tx";
import { DijkstraTx } from "../DijkstraTx";

// Real tx confirmed on the Quantum Dingo PQ devnet (block 28278, slot 593839):
// Conway-style body, one ML-DSA-44 CIP-0206 witness pair (1316 B vkey object, 2424 B sig object).
const PQ_TX_HEX = readFileSync( join( __dirname, "pqDevnetTx.hex" ), "utf8" ).trim();
const PQ_TX_ID = "9b159dcf489fd776aad1ac47eff7ed56dd8fd30c92061ae69f932eaf181aab56";
const PAY_HASH = "eafca7056fa7c800aa5a851f64053e921684e0cafb7bfe152168b1b3";

describe( "Dijkstra PQ witnesses (CIP-0206 objects)", () => {
    test( "real devnet tx decodes with variable-length vkey/signature objects", () => {
        const tx = DijkstraTx.fromCbor( PQ_TX_HEX );
        expect( tx.body.hash.toString() ).toBe( PQ_TX_ID );

        const wits = tx.witnesses.vkeyWitnesses!;
        expect( wits.length ).toBe( 1 );
        expect( wits[0].vkey.toBuffer().length ).toBe( 1316 );
        expect( wits[0].signature.toBuffer().length ).toBe( 2424 );
        // credential = blake2b_224 of the whole vkey object (address payment hash)
        expect( wits[0].vkey.hash.toString() ).toBe( PAY_HASH );
    });

    test( "generic Tx.fromCbor decodes the same PQ tx (flag at index 2)", () => {
        const tx = Tx.fromCbor( PQ_TX_HEX );
        expect( tx.isScriptValid ).toBe( true );
        expect( tx.witnesses.vkeyWitnesses![0].vkey.toBuffer().length ).toBe( 1316 );
    });

    test( "witness set re-encodes with the tag-258 set and the PQ bytes intact", () => {
        const tx = DijkstraTx.fromCbor( PQ_TX_HEX );
        const parsed = Cbor.parse( tx.witnesses.toCbor() ) as CborMap;
        const field0 = parsed.map.find( ({ k }) => k instanceof CborUInt && Number( k.num ) === 0 )!.v as CborTag;
        expect( Number( (field0 as CborTag).tag ) ).toBe( 258);
        const items = (field0.data as CborArray).array;
        expect( items.length ).toBe( 1 );
        const pair = items[0] as CborArray;
        expect( (pair.array[0] as CborBytes).bytes.length ).toBe( 1316 );
        expect( (pair.array[1] as CborBytes).bytes.length ).toBe( 2424 );

        // constructed the same way round-trips byte-identically
        const wits = tx.witnesses.vkeyWitnesses!;
        const rebuilt = new VKeyWitness({
            vkey: new VKey( wits[0].vkey.toBuffer() ),
            signature: new Signature( wits[0].signature.toBuffer() ),
        });
        expect( Buffer.from( rebuilt.toCborBytes() ).toString( "hex" ) )
            .toBe( Buffer.from( wits[0].toCborBytes() ).toString( "hex" ) );
    });

    test( "classical ed25519 witness bytes are unchanged (32 B vkey / 64 B signature)", () => {
        const vkey = new Uint8Array( 32 ).fill( 7 );
        const sig = new Uint8Array( 64 ).fill( 9 );
        const wit = new VKeyWitness({ vkey: new VKey( vkey ), signature: new Signature( sig ) });
        expect( wit.toCborBytes().length ).toBe( 101 ); // 0x82 + (2+32) + (2+64)
        const back = VKeyWitness.fromCbor( wit.toCbor() );
        expect( back.vkey.toBuffer() ).toEqual( vkey );
        expect( back.signature.toBuffer() ).toEqual( sig );
        expect( back.vkey.hash.toBuffer() ).toEqual( Uint8Array.from( blake2b_224( vkey ) ) );
    });
});
