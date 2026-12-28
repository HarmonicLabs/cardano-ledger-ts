import { ToCbor, SubCborRef, CborString, Cbor, CborObj, CborMap, CborUInt, CborArray, CborMapEntry, CanBeCborString, forceCborString, isCborObj, CborBytes } from "@harmoniclabs/cbor";
import { decodeVersionAtLeast, definiteBytes, parseCborFull } from "../../../utils/strictCbor";
import { Cloneable } from "@harmoniclabs/cbor/dist/utils/Cloneable";
import { Data, isData, dataToCborObj, dataFromCborObj } from "@harmoniclabs/plutus-data";
import { isObject } from "@harmoniclabs/obj-utils";
import { Script, ScriptType, nativeScriptToCborObj } from "../../../script";
import { Hash28 } from "../../../hashes";
import { ConwayTxRedeemer } from "./ConwayTxRedeemer";
import { isCborSet, getCborSet } from "../../../utils/getCborSet";
import { subCborRefOrUndef, getSubCborRef } from "../../../utils/getSubCborRef";
import { WitnessSetFieldSources, encodeCborSetLike, unchangedWitnessField } from "../../../utils/witnessSetCbor";
import { InvalidCborFormatError } from "../../../utils/InvalidCborFormatError";
import { ToJson } from "../../../utils/ToJson";
import { BootstrapWitness } from "../../../tx/TxWitnessSet/BootstrapWitness";
import { VKeyWitness } from "../../../tx/TxWitnessSet/VKeyWitness/VKeyWitness";

export interface IConwayTxWitnessSet {
    vkeyWitnesses?: VKeyWitness[],
    nativeScripts?: Script<ScriptType.NativeScript>[],
    bootstrapWitnesses?: BootstrapWitness[],
    plutusV1Scripts?: Script<ScriptType.PlutusV1>[],
    datums?: Data[],
    redeemers?: ConwayTxRedeemer[],
    plutusV2Scripts?: Script<ScriptType.PlutusV2>[],
    plutusV3Scripts?: Script<ScriptType.PlutusV3>[],
};

function isUndefOrCheckedArr<ArrElemT>( stuff: undefined | ArrElemT[], arrayElemCheck: (elem: ArrElemT) => boolean )
{
    return (
        stuff === undefined || (
            Array.isArray( stuff ) &&
            stuff.every( arrayElemCheck )
        )
    );
}

export function isIConwayTxWitnessSet( set: object ): set is IConwayTxWitnessSet
{
    if( !isObject( set ) ) return false;

    const {
        vkeyWitnesses,
        nativeScripts,
        bootstrapWitnesses,
        plutusV1Scripts,
        datums,
        redeemers,
        plutusV2Scripts,
        plutusV3Scripts,
    } = set as IConwayTxWitnessSet;

    return (
        isUndefOrCheckedArr(
            vkeyWitnesses,
            vkeyWit => vkeyWit instanceof VKeyWitness
        ) &&
        isUndefOrCheckedArr(
            nativeScripts,
            ns => ns instanceof Script && ns.type === ScriptType.NativeScript
        ) &&
        isUndefOrCheckedArr(
            bootstrapWitnesses,
            bootWit => bootWit instanceof BootstrapWitness
        ) &&
        isUndefOrCheckedArr(
            plutusV1Scripts,
            pv1 => pv1 instanceof Script && pv1.type === ScriptType.PlutusV1
        ) &&
        isUndefOrCheckedArr( datums, isData ) &&
        isUndefOrCheckedArr(
            redeemers,
            rdmr => rdmr instanceof ConwayTxRedeemer
        ) &&
        isUndefOrCheckedArr(
            plutusV2Scripts,
            pv2 => pv2 instanceof Script && pv2.type === ScriptType.PlutusV2
        ) &&
        isUndefOrCheckedArr(
            plutusV3Scripts,
            pv3 => pv3 instanceof Script && pv3.type === ScriptType.PlutusV3
        )
    );
}

export class ConwayTxWitnessSet
    implements IConwayTxWitnessSet, ToCbor, ToJson
{
    readonly vkeyWitnesses?: VKeyWitness[];
    readonly nativeScripts?: Script<ScriptType.NativeScript>[];
    readonly bootstrapWitnesses?: BootstrapWitness[];
    readonly plutusV1Scripts?: Script<ScriptType.PlutusV1>[];
    readonly datums?: Data[];
    readonly redeemers?: ConwayTxRedeemer[];
    readonly plutusV2Scripts?: Script<ScriptType.PlutusV2>[];
    readonly plutusV3Scripts?: Script<ScriptType.PlutusV3>[];
    
    /*
     * checks that the signer is needed
     * if true adds the witness
     * otherwise nothing happens (the signature is not added)
    **/
    readonly addVKeyWitness: ( vkeyWit: VKeyWitness ) => void
    /*
     * @returns {boolean}
     *  `true` if all the signers needed
     *  have signed the transaction; `false` otherwise
     * 
     * signers needed are:
     *  - required to spend an utxo
     *  - required by certificate
     *  - required by withdrawals
     *  - additional specified in the `requiredSigners` field
     */
    readonly isComplete: boolean

    constructor(
        witnesses: IConwayTxWitnessSet,
        public cborRef: SubCborRef | undefined = undefined,
        allRequiredSigners: Hash28[] | undefined = undefined,
        readonly sourceFields?: WitnessSetFieldSources,
    )
    {
        if(!(
            isIConwayTxWitnessSet( witnesses )
        )) throw new Error("invalid witnesses passed");


        
        const defGetter = ( name: keyof IConwayTxWitnessSet, get: () => any ) =>
        {
            Object.defineProperty(this, name, {
                get,
                set: () => {},
                enumerable: true,
                configurable: false
            });   
            /*
            definePropertyIfNotPresent(
                this, name,
                {
                    get,
                    set: () => {},
                    enumerable: true,
                    configurable: false
                }
            )
            */
        };
        function cloneArr<Stuff extends Cloneable<any>>( arr?: Stuff[] ): Stuff[]
        {
            return arr?.map( element => element.clone() ) ?? [];
        }

        function defGetterArr( name: keyof IConwayTxWitnessSet, elems?: Cloneable<any>[] )
        {
            let _elems = elems ?? [];
            defGetter(
                name,
                () => _elems.length === 0 ? undefined : cloneArr( _elems )
            );
        }

        const {
            vkeyWitnesses,
            nativeScripts,
            bootstrapWitnesses,
            plutusV1Scripts,
            datums,
            redeemers,
            plutusV2Scripts,
            plutusV3Scripts
        } = witnesses;

        const _vkeyWits = vkeyWitnesses?.map( wit => wit.clone() ) ?? [];

        defGetterArr( "vkeyWitnesses", _vkeyWits );
        defGetterArr( "bootstrapWitnesses", bootstrapWitnesses );
        defGetterArr( "datums", datums );
        defGetterArr( "nativeScripts", nativeScripts );
        defGetterArr( "plutusV1Scripts", plutusV1Scripts );
        defGetterArr( "plutusV2Scripts", plutusV2Scripts );
        // the redeemers keep the bytes they were decoded from (list or map form,
        // definite or indefinite): they are covered by the script data hash
        const _redeemersRef: SubCborRef | undefined = ( redeemers as any )?.cborRef instanceof SubCborRef ? ( redeemers as any ).cborRef : undefined;
        const _redeemers = redeemers ?? [];
        defGetter(
            "redeemers",
            () => {
                if( _redeemers.length === 0 ) return undefined;
                const arr = cloneArr( _redeemers );
                if( _redeemersRef !== undefined ) Object.defineProperty( arr, "cborRef", { value: _redeemersRef, enumerable: false } );
                return arr;
            }
        );
        defGetterArr( "plutusV3Scripts", plutusV3Scripts );

        const _reqSigs =
            Array.isArray( allRequiredSigners ) && allRequiredSigners.every( reqSig => reqSig instanceof Hash28 ) ? 
            allRequiredSigners.map( sig => sig.toString() ) :
            undefined;

        const noRequiredSigs = _reqSigs === undefined; 

        Object.defineProperty(
            this, "isComplete",
            {
                get: () => noRequiredSigs ||
                    _reqSigs.every( 
                        sig => 
                        _vkeyWits.some( 
                            wit => wit.vkey.hash.toString() === sig 
                        )
                    ),
                set: () => {},
                configurable: false,
                enumerable: true 
            }
        );

        this.addVKeyWitness = ( vkeyWit: VKeyWitness ) => {
            if( this.cborRef instanceof SubCborRef ) this.cborRef = undefined;
            _vkeyWits.push( vkeyWit.clone() );
        }

        /* DONE: this.cboRref params */
        this.cborRef = cborRef ?? subCborRefOrUndef( witnesses );
    }

    toJSON() { return this.toJson(); }
    toJson()
    {
        return {
            vkeyWitnesses: this.vkeyWitnesses?.map( vkWit => vkWit.toJson() ),
            nativeScripts: this.nativeScripts?.map( ns => ns.toJson() ),
            bootstrapWitnesses: this.bootstrapWitnesses?.map( bWit => bWit.toJson() ),
            plutusV1Scripts: this.plutusV1Scripts?.map( s => s.toJson() ),
            datums: this.datums?.map( dat => dat.toJson() ),
            redeemers: this.redeemers?.map( rdmr => rdmr.toJson() ),
            plutusV2Scripts: this.plutusV2Scripts?.map( s => s.toJson() ),
            plutusV3Scripts: this.plutusV3Scripts?.map( s => s.toJson() ),
        }
    }

    toCborBytes(): Uint8Array
    {
        if( this.cborRef instanceof SubCborRef ) return this.cborRef.toBuffer();
        return this.toCbor();
    }
    toCbor(): CborString
    {
        if( this.cborRef instanceof SubCborRef )
        {
            // TODO: validate cbor structure
            // we assume correctness here
            return this.cborRef.toBuffer();
        }
        
        return Cbor.encode( this.toCborObj() );
    }
    toCborObj(): CborObj
    {
        if( this.cborRef instanceof SubCborRef )
        {
            // TODO: validate cbor structure
            // we assume correctness here
            return Cbor.parse( this.cborRef.toBuffer() );
        }
        return new CborMap(
            ([
                this.vkeyWitnesses === undefined ? undefined :
                {
                    k: new CborUInt( 0 ),
                    v: encodeCborSetLike(
                        this.sourceFields?.[0],
                        this.vkeyWitnesses.map( witness => witness.toCborObj() )
                    )
                },

                this.nativeScripts === undefined ? undefined :
                {
                    k: new CborUInt( 1 ),
                    v: unchangedWitnessField(
                        this.sourceFields?.[1],
                        this.nativeScripts.map( 
                            nativeScript => nativeScript instanceof Script ?
                            Cbor.parse( nativeScript.bytes ) :
                            nativeScriptToCborObj( nativeScript )
                        )
                    )
                },

                this.bootstrapWitnesses === undefined ? undefined :
                {
                    k: new CborUInt( 2 ),
                    v: unchangedWitnessField(
                        this.sourceFields?.[2],
                        this.bootstrapWitnesses.map( w => w.toCborObj() )
                    )
                },

                this.plutusV1Scripts === undefined ? undefined :
                {
                    k: new CborUInt( 3 ),
                    v: unchangedWitnessField(
                        this.sourceFields?.[3],
                        this.plutusV1Scripts
                        .map( Script.encodePlutusScriptForWitnessSet )
                    )
                },

                this.datums === undefined ? undefined :
                {
                    k: new CborUInt( 4 ),
                    v: unchangedWitnessField(
                        this.sourceFields?.[4],
                        this.datums.map( dataToCborObj )
                    )
                },

                this.redeemers === undefined ? undefined :
                {
                    k: new CborUInt( 5 ),
                    v: this.sourceFields?.[5] ??
                    ( ( this.redeemers as any ).cborRef instanceof SubCborRef ?
                        Cbor.parse( ( this.redeemers as any ).cborRef.toBuffer() ) :
                        new CborMap(
                            this.redeemers.map( r => r.toCborMapEntry() )
                        )
                    )
                },

                this.plutusV2Scripts === undefined ? undefined :
                {
                    k: new CborUInt( 6 ),
                    v: unchangedWitnessField(
                        this.sourceFields?.[6],
                        this.plutusV2Scripts
                        .map( Script.encodePlutusScriptForWitnessSet )
                    )
                },

                this.plutusV3Scripts === undefined ? undefined :
                {
                    k: new CborUInt( 7 ),
                    v: unchangedWitnessField(
                        this.sourceFields?.[7],
                        this.plutusV3Scripts
                        .map( Script.encodePlutusScriptForWitnessSet )
                    )
                },
            ]
            .filter( elem => elem !== undefined ) as CborMapEntry[])
        )
    }

    static fromCbor( cStr: CanBeCborString ): ConwayTxWitnessSet
    {
        return ConwayTxWitnessSet.fromCborObj( parseCborFull( cStr, "ConwayTxWitnessSet" ) );
    }

    static fromCborObj( cObj: CborObj ): ConwayTxWitnessSet
    {
        if(!( 
            cObj instanceof CborMap 
            // && cObj.map.length >= 8
        ))throw new InvalidCborFormatError("ConwayTxWitnessSet");

        let fields: (CborObj | undefined)[] = new Array( 8 ).fill( undefined );

        for( let i = 0; i < 8; i++)
        {
            const { v } = cObj.map.find(
                ({ k }) => k instanceof CborUInt && Number( k.num ) === i
            ) ?? { v: undefined };

            if( v === undefined || !isCborObj( v ) ) continue;

            fields[i] = v;
        }

        const [
            _vkey,
            _native,
            _bootstrap,
            _plutusV1,
            _dats,
            _reds,
            _plutusV2,
            _plutusV3,
        ] = fields;

        // redeemer might be either array or map in conway
        //* TO DO: ASK About Adding Redeemers after dats/ums */
        if(!(
            (_vkey === undefined        || isCborSet( _vkey ) )      &&
            (_native === undefined      || isCborSet( _native ) )    &&
            (_bootstrap === undefined   || isCborSet( _bootstrap ) ) &&
            (_plutusV1 === undefined    || isCborSet( _plutusV1 ) )  &&
            (_dats === undefined        || isCborSet( _dats ) )      &&
            (_plutusV2 === undefined    || isCborSet( _plutusV2 ) )  &&
            (_plutusV3 === undefined    || isCborSet( _plutusV3 ) )
        )) throw new InvalidCborFormatError("ConwayTxWitnessSet");

        return new ConwayTxWitnessSet({
            vkeyWitnesses: _vkey === undefined ? undefined : getCborSet( _vkey ).map( VKeyWitness.fromCborObj ),
            nativeScripts: _native === undefined ? undefined : 
                getCborSet( _native ).map( nativeCborObj => 
                    new Script(
                        ScriptType.NativeScript, 
                        Cbor.encode( nativeCborObj )
                    )
                ),
            bootstrapWitnesses: _bootstrap === undefined ? undefined :
                getCborSet( _bootstrap ).map( BootstrapWitness.fromCborObj ),
            plutusV1Scripts: _plutusV1 === undefined ? undefined :
                getCborSet( _plutusV1 ).map( cbor =>
                    Script.plutusV1( Cbor.encode( new CborBytes( definiteBytes( cbor, "plutus V1 script" ) ) ) )
                ),
            datums: _dats === undefined ? undefined :
                getCborSet( _dats ).map( dataFromCborObj ),
            redeemers: _reds === undefined ? undefined : witnessRedeemersFromCborObj( _reds ),
            plutusV2Scripts: _plutusV2 === undefined ? undefined :
                getCborSet( _plutusV2 ).map( cbor =>
                    Script.plutusV2( Cbor.encode( new CborBytes( definiteBytes( cbor, "plutus V2 script" ) ) ) )
                ),
            plutusV3Scripts: _plutusV3 === undefined ? undefined :
                getCborSet( _plutusV3 ).map( cbor =>
                    Script.plutusV3( Cbor.encode( new CborBytes( definiteBytes( cbor, "plutus V3 script" ) ) ) )
                ),
        }, getSubCborRef( cObj ), undefined, fields);
    }

}

/**
 * `redeemers` as cardano-ledger decodes them from protocol version 9: the map form
 * `{ [tag, index] => [data, ex_units] }` or (below version 12) the list form, either
 * definite or indefinite, never empty. The result carries the source bytes
 * (`cborRef`), which the witness set re-emits.
 */
function witnessRedeemersFromCborObj( cbor: CborObj ): ConwayTxRedeemer[]
{
    let result: ConwayTxRedeemer[];
    if( cbor instanceof CborMap )
    {
        result = cbor.map.map( ConwayTxRedeemer.fromCborMapEntry );
    }
    else if( cbor instanceof CborArray )
    {
        if( decodeVersionAtLeast( 12 ) ) throw new Error("list encoding of redeemers is not supported from protocol version 12");
        result = cbor.array.map( ConwayTxRedeemer.fromCborObj );
    }
    else throw new Error("invalid format for witness set redeemers field");

    if( result.length === 0 ) throw new Error("invalid witness set redeemers field: empty redeemers");
    Object.defineProperty( result, "cborRef", { value: getSubCborRef( cbor ), enumerable: false } );
    return result;
}
