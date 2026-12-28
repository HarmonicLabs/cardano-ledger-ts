import { Cbor, CborArray, CborBytes, CborMap, CborObj, CborUInt } from "@harmoniclabs/cbor";
import { DataI } from "@harmoniclabs/plutus-data";
import { ExBudget } from "@harmoniclabs/plutus-machine";
import { toHex } from "@harmoniclabs/uint8array-utils";
import { ConwayTxRedeemer } from "../../../eras/conway/tx/ConwayTxRedeemer";
import { ConwayTxWitnessSet } from "../../../eras/conway/tx/ConwayTxWitnessSet";
import { DijkstraTxRedeemer } from "../../../eras/dijkstra/tx/DijkstraTxRedeemer";
import { DijkstraTxWitnessSet } from "../../../eras/dijkstra/tx/DijkstraTxWitnessSet";
import { Hash32, Signature } from "../../../hashes";
import { TxRedeemer, TxRedeemerTag } from "../TxRedeemer";
import { TxWitnessSet } from "../TxWitnessSet";
import { VKey } from "../VKey";
import { VKeyWitness } from "../VKeyWitness/VKeyWitness";

const exUnits = () => new CborArray([ new CborUInt( 1_000 ), new CborUInt( 2_000 ) ]);

// { [ mint, 0 ] => [ 42, [ 1000, 2000 ] ] }
const REDEEMERS_MAP = toHex( Cbor.encode( new CborMap([{
    k: new CborArray([ new CborUInt( 1 ), new CborUInt( 0 ) ]),
    v: new CborArray([ new CborUInt( 42 ), exUnits() ])
}]) ) );

// [ [ mint, 0, 42, [ 1000, 2000 ] ] ]
const REDEEMERS_LIST = new CborArray([
    new CborArray([ new CborUInt( 1 ), new CborUInt( 0 ), new CborUInt( 42 ), exUnits() ])
]);

const redeemerArgs = () => ({
    tag: TxRedeemerTag.Mint as number,
    index: 0,
    data: new DataI( 42 ),
    execUnits: new ExBudget({ mem: 1_000, cpu: 2_000 })
});

function redeemersField( ws: { toCborObj: () => CborObj } ): CborObj | undefined {
    return ( ws.toCborObj() as CborMap ).map.find( ({ k }) => k instanceof CborUInt && Number( k.num ) === 5 )?.v;
}

// From protocol version 12 the ledger accepts redeemers only as a map; Conway accepts both forms.
describe( "redeemers of a witness set built from scratch", () => {

    test( "TxWitnessSet writes a map", () => {
        const ws = new TxWitnessSet({ redeemers: [ new TxRedeemer( redeemerArgs() ) ] });
        expect( toHex( Cbor.encode( redeemersField( ws )! ) ) ).toBe( REDEEMERS_MAP );
        expect( TxWitnessSet.fromCbor( ws.toCbor() ).redeemers?.map( r => r.toJson() ) ).toEqual( ws.redeemers?.map( r => r.toJson() ) );
    });

    test( "ConwayTxWitnessSet writes a map", () => {
        const ws = new ConwayTxWitnessSet({ redeemers: [ new ConwayTxRedeemer( redeemerArgs() ) ] });
        expect( toHex( Cbor.encode( redeemersField( ws )! ) ) ).toBe( REDEEMERS_MAP );
    });

    test( "DijkstraTxWitnessSet writes a map that its own decoder accepts", () => {
        const ws = new DijkstraTxWitnessSet({ redeemers: [ new DijkstraTxRedeemer( redeemerArgs() ) ] });
        expect( toHex( Cbor.encode( redeemersField( ws )! ) ) ).toBe( REDEEMERS_MAP );
        expect( DijkstraTxWitnessSet.fromCbor( ws.toCbor() ).redeemers?.length ).toBe( 1 );
    });
});

describe( "redeemers decoded as a list", () => {

    const KEY = new Uint8Array( 32 ).fill( 1 );
    const SIG = new Uint8Array( 64 ).fill( 3 );
    const bytes = toHex( Cbor.encode( new CborMap([
        { k: new CborUInt( 0 ), v: new CborArray([ new CborArray([ new CborBytes( KEY ), new CborBytes( SIG ) ]) ]) },
        { k: new CborUInt( 5 ), v: REDEEMERS_LIST },
    ]) ) );
    const otherWitness = () => new VKeyWitness({
        vkey: new VKey( new Hash32( new Uint8Array( 32 ).fill( 2 ) ) ),
        signature: new Signature( SIG )
    });

    test.each([
        [ "TxWitnessSet", TxWitnessSet ],
        [ "ConwayTxWitnessSet", ConwayTxWitnessSet ],
    ])( "%s keeps the list when a witness is appended", ( _name, WitnessSet ) => {
        const ws = WitnessSet.fromCbor( bytes );
        expect( toHex( ws.toCbor() ) ).toBe( bytes );

        ws.addVKeyWitness( otherWitness() );

        expect( ws.vkeyWitnesses?.length ).toBe( 2 );
        expect( toHex( Cbor.encode( redeemersField( ws )! ) ) ).toBe( toHex( Cbor.encode( REDEEMERS_LIST ) ) );
    });
});
