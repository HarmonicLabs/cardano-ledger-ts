import { Cbor, CborArray, CborBytes, CborUInt } from "@harmoniclabs/cbor";
import { PoolParams } from "../../../common/ledger/PoolParams";
import { DijkstraCertPoolRegistration, dijkstraCertificateFromCborObj } from "../DijkstraCertificates";

const poolParams = new PoolParams({
    operator: new Uint8Array( 28 ).fill( 1 ),
    vrfKeyHash: new Uint8Array( 32 ).fill( 2 ),
    pledge: 0,
    cost: 0,
    margin: 1,
    rewardAccount: new Uint8Array( 28 ).fill( 3 ),
    owners: [],
    relays: []
});

const certWithBls = ( pkLen: number, popLen: number ) =>
    new DijkstraCertPoolRegistration({
        poolParams,
        blsKey: {
            publicKey: new Uint8Array( pkLen ),
            possessionProof: new Uint8Array( popLen )
        }
    });

describe("Dijkstra pool registration bls_key lengths", () => {

    test.each([
        [ 192, 96 ],
        [ 96, 48 ]
    ] as const)( "accepts [%i, %i] in constructor and decoder", ( pkLen, popLen ) => {
        const cert = certWithBls( pkLen, popLen );
        const encoded = Cbor.encode( cert.toCborObj() );

        const parsed = DijkstraCertPoolRegistration.fromCborObj( Cbor.parse( encoded ) );
        expect( parsed.blsKey!.publicKey.length ).toBe( pkLen );
        expect( parsed.blsKey!.possessionProof.length ).toBe( popLen );
        expect( dijkstraCertificateFromCborObj( Cbor.parse( encoded ) ) ).toBeInstanceOf( DijkstraCertPoolRegistration );
    });

    test("rejects other length pairs", () => {
        expect( () => certWithBls( 192, 48 ) ).toThrow( /invalid bls_key/ );
        expect( () => certWithBls( 96, 96 ) ).toThrow( /invalid bls_key/ );

        const params = poolParams.toCborObjArray();
        const parsed = new CborArray([
            new CborUInt( 3 ),
            params[0], params[1],
            new CborArray([ new CborBytes( new Uint8Array( 192 ) ), new CborBytes( new Uint8Array( 48 ) ) ]),
            ...params.slice( 2 )
        ]);
        expect( () => DijkstraCertPoolRegistration.fromCborObj( parsed ) ).toThrow( /invalid bls_key/ );
    });
});
