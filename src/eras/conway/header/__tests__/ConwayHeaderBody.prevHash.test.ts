import { Cbor, CborArray, CborSimple } from "@harmoniclabs/cbor";
import { ConwayHeaderBody } from "../ConwayHeaderBody";

describe("ConwayHeaderBody prev_hash", () => {

    const bytes32 = new Uint8Array( 32 ).fill( 0x11 );
    const makeBody = ( prevHash?: Uint8Array ) => new ConwayHeaderBody({
        blockNumber: 1,
        slot: 2,
        prevHash,
        issuerPubKey: bytes32,
        vrfPubKey: bytes32,
        vrfResult: { proofHash: new Uint8Array( 64 ), proof: new Uint8Array( 80 ) },
        blockBodySize: 0,
        blockBodyHash: bytes32,
        opCert: {
            kesPubKey: bytes32,
            sequenceNumber: 0,
            kesPeriod: 0,
            signature: new Uint8Array( 64 )
        },
        protocolVersion: { major: 9, minor: 0 }
    });

    test("null prev_hash decodes as undefined", () => {
        const encoded = makeBody().toCborObj();
        expect( encoded.array[2] ).toBeInstanceOf( CborSimple );
        expect( (encoded.array[2] as CborSimple).simple ).toBe( null );

        const parsed = ConwayHeaderBody.fromCborObj( Cbor.parse( Cbor.encode( encoded ) ) );
        expect( parsed.prevHash ).toBeUndefined();
        expect( parsed.toCborObj().array[2] ).toBeInstanceOf( CborSimple );
    });

    test("a non-null simple value is still rejected as prev_hash", () => {
        const bad = makeBody().toCborObj();
        bad.array[2] = CborSimple.false;
        expect( () => ConwayHeaderBody.fromCborObj( Cbor.parse( Cbor.encode( bad ) ) ) ).toThrow();
    });
});
