import { blake2b_224 } from "@harmoniclabs/crypto";
import { PubKeyHash } from "../../credentials/PubKeyHash";
import { Hash } from "../../hashes/Hash";

/**
 * A public key in a vkey witness.
 * Classical ed25519 vkeys are 32 bytes; CIP-0206 post-quantum vkey objects
 * (e.g. 1316 B ML-DSA-44) are carried as-is, so the length is not fixed.
 * The credential hash is always `blake2b_224` of the stored bytes.
 */
export class VKey extends Hash
{
    /**
     * getter
     */
    
    // --------- hash ---- //
    private _hash!: PubKeyHash;

    get hash(): PubKeyHash
    {
        if( this._hash instanceof PubKeyHash ) return this._hash;

        this._hash = new PubKeyHash(
            Uint8Array.from(
                blake2b_224( this.toBuffer() )
            )
        );

        return this._hash;
    }
    
    constructor( bs: string | Uint8Array | Hash )
    {
        super( bs instanceof Hash ? bs.toBuffer() : bs );
    }
};