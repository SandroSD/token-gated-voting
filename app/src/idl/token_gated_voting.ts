/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/token_gated_voting.json`.
 */
export type TokenGatedVoting = {
  "address": "9gihpHLJdJciDwZ8hS9Mp8RFih6Ks3GSJdKeNoszT3Hs",
  "metadata": {
    "name": "tokenGatedVoting",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "activateProposal",
      "discriminator": [
        90,
        186,
        203,
        234,
        70,
        185,
        191,
        21
      ],
      "accounts": [
        {
          "name": "proposer",
          "signer": true
        },
        {
          "name": "realm",
          "relations": [
            "proposal"
          ]
        },
        {
          "name": "proposal",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "cancelProposal",
      "discriminator": [
        106,
        74,
        128,
        146,
        19,
        65,
        39,
        23
      ],
      "accounts": [
        {
          "name": "signer",
          "docs": [
            "The proposer or the realm authority."
          ],
          "signer": true
        },
        {
          "name": "realm",
          "relations": [
            "proposal",
            "proposerVoter"
          ]
        },
        {
          "name": "proposal",
          "writable": true
        },
        {
          "name": "proposerVoter",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "realm"
              },
              {
                "kind": "account",
                "path": "proposal.proposer",
                "account": "proposal"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "castVote",
      "discriminator": [
        20,
        212,
        15,
        189,
        69,
        180,
        69,
        151
      ],
      "accounts": [
        {
          "name": "signer",
          "docs": [
            "The voter's owner or their delegate. Pays rent for the vote record."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "realm",
          "relations": [
            "voter",
            "proposal"
          ]
        },
        {
          "name": "voter",
          "docs": [
            "The seeds use the owner stored in the record, so a delegate can sign for it."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "realm"
              },
              {
                "kind": "account",
                "path": "voter.owner",
                "account": "voter"
              }
            ]
          }
        },
        {
          "name": "proposal",
          "writable": true
        },
        {
          "name": "voteRecord",
          "docs": [
            "One record per (proposal, owner). A second `init` fails: that is the duplicate-vote guard,",
            "and it also stops an owner and their delegate from voting twice."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "proposal"
              },
              {
                "kind": "account",
                "path": "voter.owner",
                "account": "voter"
              }
            ]
          }
        },
        {
          "name": "memberBadge",
          "docs": [
            "Badge account of the voter's owner. Needed only when the realm has a membership gate."
          ],
          "optional": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "choice",
          "type": {
            "defined": {
              "name": "voteChoice"
            }
          }
        }
      ]
    },
    {
      "name": "closeProposal",
      "discriminator": [
        213,
        178,
        139,
        19,
        50,
        191,
        82,
        245
      ],
      "accounts": [
        {
          "name": "proposer",
          "docs": [
            "Receives the rent. Must be the proposer."
          ],
          "writable": true,
          "signer": true,
          "relations": [
            "proposal"
          ]
        },
        {
          "name": "proposal",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "closeVoteRecord",
      "discriminator": [
        41,
        137,
        198,
        76,
        80,
        223,
        157,
        10
      ],
      "accounts": [
        {
          "name": "owner",
          "docs": [
            "Receives the rent. Must be the voter the record belongs to."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "voteRecord",
          "writable": true
        },
        {
          "name": "proposal"
        }
      ],
      "args": []
    },
    {
      "name": "createProposal",
      "discriminator": [
        132,
        116,
        68,
        174,
        216,
        160,
        198,
        22
      ],
      "accounts": [
        {
          "name": "proposer",
          "docs": [
            "Pays rent for the proposal and becomes its proposer."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "realm",
          "writable": true
        },
        {
          "name": "voter",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "realm"
              },
              {
                "kind": "account",
                "path": "proposer"
              }
            ]
          }
        },
        {
          "name": "proposal",
          "docs": [
            "The id is the realm's running counter, so proposals can be listed by deriving 0..count."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  112,
                  111,
                  115,
                  97,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "realm"
              },
              {
                "kind": "account",
                "path": "realm.proposalCount",
                "account": "realm"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "title",
          "type": "string"
        },
        {
          "name": "descriptionUri",
          "type": "string"
        },
        {
          "name": "descriptionHash",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "votingSecs",
          "type": "i64"
        },
        {
          "name": "weightMode",
          "type": {
            "defined": {
              "name": "weightMode"
            }
          }
        }
      ]
    },
    {
      "name": "createVoter",
      "discriminator": [
        6,
        24,
        245,
        52,
        243,
        255,
        148,
        25
      ],
      "accounts": [
        {
          "name": "owner",
          "docs": [
            "Pays rent and owns the voter record."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "realm"
        },
        {
          "name": "voter",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "realm"
              },
              {
                "kind": "account",
                "path": "owner"
              }
            ]
          }
        },
        {
          "name": "memberBadge",
          "docs": [
            "Badge account of `owner`. Needed only when the realm has a membership gate."
          ],
          "optional": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "deposit",
      "discriminator": [
        242,
        35,
        198,
        137,
        82,
        225,
        242,
        182
      ],
      "accounts": [
        {
          "name": "owner",
          "writable": true,
          "signer": true
        },
        {
          "name": "realm",
          "writable": true
        },
        {
          "name": "voter",
          "docs": [
            "The seeds include the signer, so nobody can deposit into someone else's record."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "realm"
              },
              {
                "kind": "account",
                "path": "owner"
              }
            ]
          }
        },
        {
          "name": "governanceMint"
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "realm"
              }
            ]
          }
        },
        {
          "name": "ownerTokenAccount",
          "writable": true
        },
        {
          "name": "tokenProgram"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "enableMembershipGate",
      "discriminator": [
        218,
        77,
        188,
        13,
        244,
        249,
        113,
        137
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "realm"
          ]
        },
        {
          "name": "realm",
          "writable": true
        },
        {
          "name": "membershipMint",
          "docs": [
            "The badge mint. It must belong to the Token-2022 program because it needs extensions."
          ]
        }
      ],
      "args": []
    },
    {
      "name": "finalizeProposal",
      "discriminator": [
        23,
        68,
        51,
        167,
        109,
        173,
        187,
        164
      ],
      "accounts": [
        {
          "name": "caller",
          "signer": true
        },
        {
          "name": "realm",
          "relations": [
            "proposal",
            "proposerVoter"
          ]
        },
        {
          "name": "proposal",
          "writable": true
        },
        {
          "name": "proposerVoter",
          "docs": [
            "The proposer's record, to release their open-proposal slot."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "realm"
              },
              {
                "kind": "account",
                "path": "proposal.proposer",
                "account": "proposal"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "initializeRealm",
      "discriminator": [
        252,
        61,
        206,
        50,
        109,
        163,
        242,
        27
      ],
      "accounts": [
        {
          "name": "authority",
          "docs": [
            "Pays rent for the realm and the vault, and becomes the realm authority."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "governanceMint",
          "docs": [
            "Governance token. Must belong to the token program passed below."
          ]
        },
        {
          "name": "realm",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  97,
                  108,
                  109
                ]
              },
              {
                "kind": "account",
                "path": "authority"
              },
              {
                "kind": "arg",
                "path": "args.name"
              }
            ]
          }
        },
        {
          "name": "vault",
          "docs": [
            "Holds every deposit. Its owner is the realm PDA, so only this program can move funds."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "realm"
              }
            ]
          }
        },
        {
          "name": "tokenProgram"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "args",
          "type": {
            "defined": {
              "name": "initializeRealmArgs"
            }
          }
        }
      ]
    },
    {
      "name": "issueMembership",
      "discriminator": [
        249,
        56,
        118,
        255,
        30,
        18,
        140,
        60
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "realm"
          ]
        },
        {
          "name": "realm"
        },
        {
          "name": "membershipMint",
          "writable": true
        },
        {
          "name": "member"
        },
        {
          "name": "memberBadge",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        }
      ],
      "args": []
    },
    {
      "name": "revokeMembership",
      "discriminator": [
        109,
        67,
        109,
        170,
        189,
        213,
        233,
        204
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "realm"
          ]
        },
        {
          "name": "realm"
        },
        {
          "name": "membershipMint",
          "writable": true
        },
        {
          "name": "member"
        },
        {
          "name": "memberBadge",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        }
      ],
      "args": []
    },
    {
      "name": "withdraw",
      "discriminator": [
        183,
        18,
        70,
        156,
        148,
        109,
        161,
        34
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true
        },
        {
          "name": "realm",
          "writable": true
        },
        {
          "name": "voter",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "realm"
              },
              {
                "kind": "account",
                "path": "owner"
              }
            ]
          }
        },
        {
          "name": "governanceMint"
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "realm"
              }
            ]
          }
        },
        {
          "name": "ownerTokenAccount",
          "writable": true
        },
        {
          "name": "tokenProgram"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "proposal",
      "discriminator": [
        26,
        94,
        189,
        187,
        116,
        136,
        53,
        33
      ]
    },
    {
      "name": "realm",
      "discriminator": [
        197,
        236,
        164,
        155,
        120,
        56,
        152,
        56
      ]
    },
    {
      "name": "voteRecord",
      "discriminator": [
        112,
        9,
        123,
        165,
        234,
        9,
        157,
        167
      ]
    },
    {
      "name": "voter",
      "discriminator": [
        241,
        93,
        35,
        191,
        254,
        147,
        17,
        202
      ]
    }
  ],
  "events": [
    {
      "name": "delegateSet",
      "discriminator": [
        103,
        126,
        239,
        131,
        201,
        31,
        212,
        253
      ]
    },
    {
      "name": "deposited",
      "discriminator": [
        111,
        141,
        26,
        45,
        161,
        35,
        100,
        57
      ]
    },
    {
      "name": "memberIssued",
      "discriminator": [
        223,
        193,
        142,
        219,
        78,
        233,
        26,
        251
      ]
    },
    {
      "name": "memberRevoked",
      "discriminator": [
        115,
        99,
        221,
        144,
        61,
        53,
        67,
        24
      ]
    },
    {
      "name": "membershipGateEnabled",
      "discriminator": [
        131,
        151,
        195,
        84,
        93,
        146,
        144,
        125
      ]
    },
    {
      "name": "proposalActivated",
      "discriminator": [
        165,
        205,
        106,
        34,
        20,
        77,
        79,
        219
      ]
    },
    {
      "name": "proposalCancelled",
      "discriminator": [
        253,
        59,
        104,
        46,
        129,
        78,
        9,
        14
      ]
    },
    {
      "name": "proposalClosed",
      "discriminator": [
        57,
        90,
        47,
        164,
        105,
        55,
        97,
        27
      ]
    },
    {
      "name": "proposalCreated",
      "discriminator": [
        186,
        8,
        160,
        108,
        81,
        13,
        51,
        206
      ]
    },
    {
      "name": "proposalFinalized",
      "discriminator": [
        159,
        104,
        210,
        220,
        86,
        209,
        61,
        51
      ]
    },
    {
      "name": "realmCreated",
      "discriminator": [
        229,
        213,
        227,
        122,
        30,
        128,
        253,
        170
      ]
    },
    {
      "name": "realmUpdated",
      "discriminator": [
        235,
        24,
        64,
        171,
        184,
        6,
        170,
        226
      ]
    },
    {
      "name": "voteCast",
      "discriminator": [
        39,
        53,
        195,
        104,
        188,
        17,
        225,
        213
      ]
    },
    {
      "name": "voteChanged",
      "discriminator": [
        79,
        26,
        11,
        164,
        223,
        15,
        1,
        154
      ]
    },
    {
      "name": "voterCreated",
      "discriminator": [
        211,
        244,
        166,
        5,
        238,
        33,
        110,
        76
      ]
    },
    {
      "name": "withdrawn",
      "discriminator": [
        20,
        89,
        223,
        198,
        194,
        124,
        219,
        13
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "unauthorized",
      "msg": "Signer is not allowed to perform this action"
    },
    {
      "code": 6001,
      "name": "invalidState",
      "msg": "Proposal is not in a state that allows this action"
    },
    {
      "code": 6002,
      "name": "votingNotStarted",
      "msg": "Voting has not started yet"
    },
    {
      "code": 6003,
      "name": "votingEnded",
      "msg": "Voting period has ended"
    },
    {
      "code": 6004,
      "name": "votingNotEnded",
      "msg": "Voting period has not ended yet"
    },
    {
      "code": 6005,
      "name": "zeroAmount",
      "msg": "Amount must be greater than zero"
    },
    {
      "code": 6006,
      "name": "insufficientDeposit",
      "msg": "Deposited balance is lower than the requested amount"
    },
    {
      "code": 6007,
      "name": "tokensLocked",
      "msg": "Tokens are locked until the lock expires and active proposals finish"
    },
    {
      "code": 6008,
      "name": "belowProposalThreshold",
      "msg": "Deposited weight is below the minimum required to create a proposal"
    },
    {
      "code": 6009,
      "name": "tooManyActiveProposals",
      "msg": "Too many active proposals for this proposer"
    },
    {
      "code": 6010,
      "name": "invalidBps",
      "msg": "Basis points value is out of range"
    },
    {
      "code": 6011,
      "name": "invalidDuration",
      "msg": "Voting duration is outside the allowed range"
    },
    {
      "code": 6012,
      "name": "stringTooLong",
      "msg": "Text is longer than the allowed maximum"
    },
    {
      "code": 6013,
      "name": "wrongMint",
      "msg": "Mint does not match the one configured for this realm"
    },
    {
      "code": 6014,
      "name": "notAMember",
      "msg": "Voter does not hold the membership badge"
    },
    {
      "code": 6015,
      "name": "overflow",
      "msg": "Arithmetic overflow"
    },
    {
      "code": 6016,
      "name": "sameChoice",
      "msg": "New vote choice equals the current one"
    },
    {
      "code": 6017,
      "name": "hasVotes",
      "msg": "Proposal already has votes"
    },
    {
      "code": 6018,
      "name": "noWeight",
      "msg": "Voter has no voting weight"
    },
    {
      "code": 6019,
      "name": "unsupportedMintExtension",
      "msg": "Mint uses a Token-2022 extension this program does not support"
    },
    {
      "code": 6020,
      "name": "proposalNotTerminal",
      "msg": "Proposal is not in a terminal state"
    },
    {
      "code": 6021,
      "name": "depositTooLate",
      "msg": "Deposit was made after voting started, so it cannot vote on this proposal"
    }
  ],
  "types": [
    {
      "name": "delegateSet",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "realm",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "delegate",
            "type": {
              "option": "pubkey"
            }
          }
        ]
      }
    },
    {
      "name": "deposited",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "realm",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "docs": [
              "Amount actually credited (vault balance delta), not the requested amount."
            ],
            "type": "u64"
          },
          {
            "name": "totalDeposited",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "initializeRealmArgs",
      "docs": [
        "Arguments grouped in one struct so the PDA seeds can read `args.name`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "name",
            "type": "string"
          },
          {
            "name": "minWeightToPropose",
            "type": "u64"
          },
          {
            "name": "minVotingSecs",
            "type": "i64"
          },
          {
            "name": "maxVotingSecs",
            "type": "i64"
          },
          {
            "name": "quorumBps",
            "type": "u16"
          },
          {
            "name": "passThresholdBps",
            "type": "u16"
          },
          {
            "name": "maxActiveProposals",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "memberIssued",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "realm",
            "type": "pubkey"
          },
          {
            "name": "member",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "memberRevoked",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "realm",
            "type": "pubkey"
          },
          {
            "name": "member",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "membershipGateEnabled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "realm",
            "type": "pubkey"
          },
          {
            "name": "membershipMint",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "proposal",
      "docs": [
        "A proposal. PDA seeds: `[PROPOSAL_SEED, realm, id_le_bytes]`.",
        "`realm` is the first field so memcmp filters at offset 8 work."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "realm",
            "type": "pubkey"
          },
          {
            "name": "id",
            "type": "u64"
          },
          {
            "name": "proposer",
            "type": "pubkey"
          },
          {
            "name": "title",
            "type": "string"
          },
          {
            "name": "descriptionUri",
            "type": "string"
          },
          {
            "name": "descriptionHash",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "state",
            "type": {
              "defined": {
                "name": "proposalState"
              }
            }
          },
          {
            "name": "weightMode",
            "type": {
              "defined": {
                "name": "weightMode"
              }
            }
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "votingSecs",
            "type": "i64"
          },
          {
            "name": "votingStartsAt",
            "type": "i64"
          },
          {
            "name": "votingEndsAt",
            "type": "i64"
          },
          {
            "name": "quorumBps",
            "docs": [
              "Snapshot of the realm parameters at creation."
            ],
            "type": "u16"
          },
          {
            "name": "passThresholdBps",
            "type": "u16"
          },
          {
            "name": "quorumBase",
            "docs": [
              "`realm.total_deposited` at activation."
            ],
            "type": "u64"
          },
          {
            "name": "yesWeight",
            "type": "u128"
          },
          {
            "name": "noWeight",
            "type": "u128"
          },
          {
            "name": "abstainWeight",
            "type": "u128"
          },
          {
            "name": "participatingRaw",
            "docs": [
              "Sum of raw deposited tokens that took part (mode independent)."
            ],
            "type": "u64"
          },
          {
            "name": "voteCount",
            "type": "u32"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "reserved",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "proposalActivated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "proposal",
            "type": "pubkey"
          },
          {
            "name": "votingStartsAt",
            "type": "i64"
          },
          {
            "name": "votingEndsAt",
            "type": "i64"
          },
          {
            "name": "quorumBase",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "proposalCancelled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "proposal",
            "type": "pubkey"
          },
          {
            "name": "cancelledBy",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "proposalClosed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "proposal",
            "type": "pubkey"
          },
          {
            "name": "proposer",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "proposalCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "realm",
            "type": "pubkey"
          },
          {
            "name": "proposal",
            "type": "pubkey"
          },
          {
            "name": "id",
            "type": "u64"
          },
          {
            "name": "proposer",
            "type": "pubkey"
          },
          {
            "name": "weightMode",
            "type": {
              "defined": {
                "name": "weightMode"
              }
            }
          }
        ]
      }
    },
    {
      "name": "proposalFinalized",
      "docs": [
        "Full tally, so the result survives `close_proposal`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "proposal",
            "type": "pubkey"
          },
          {
            "name": "state",
            "type": {
              "defined": {
                "name": "proposalState"
              }
            }
          },
          {
            "name": "yesWeight",
            "type": "u128"
          },
          {
            "name": "noWeight",
            "type": "u128"
          },
          {
            "name": "abstainWeight",
            "type": "u128"
          },
          {
            "name": "participatingRaw",
            "type": "u64"
          },
          {
            "name": "quorumBase",
            "type": "u64"
          },
          {
            "name": "voteCount",
            "type": "u32"
          }
        ]
      }
    },
    {
      "name": "proposalState",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "draft"
          },
          {
            "name": "active"
          },
          {
            "name": "succeeded"
          },
          {
            "name": "defeated"
          },
          {
            "name": "cancelled"
          }
        ]
      }
    },
    {
      "name": "realm",
      "docs": [
        "Governance configuration. PDA seeds: `[REALM_SEED, authority, name]`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "governanceMint",
            "type": "pubkey"
          },
          {
            "name": "governanceTokenProgram",
            "type": "pubkey"
          },
          {
            "name": "membershipMint",
            "docs": [
              "Membership badge mint. `Pubkey::default()` means \"no gate\"."
            ],
            "type": "pubkey"
          },
          {
            "name": "name",
            "type": "string"
          },
          {
            "name": "minWeightToPropose",
            "type": "u64"
          },
          {
            "name": "minVotingSecs",
            "type": "i64"
          },
          {
            "name": "maxVotingSecs",
            "type": "i64"
          },
          {
            "name": "quorumBps",
            "type": "u16"
          },
          {
            "name": "passThresholdBps",
            "type": "u16"
          },
          {
            "name": "maxActiveProposals",
            "type": "u8"
          },
          {
            "name": "proposalCount",
            "type": "u64"
          },
          {
            "name": "totalDeposited",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          },
          {
            "name": "reserved",
            "type": {
              "array": [
                "u8",
                64
              ]
            }
          }
        ]
      }
    },
    {
      "name": "realmCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "realm",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "governanceMint",
            "type": "pubkey"
          },
          {
            "name": "quorumBps",
            "type": "u16"
          },
          {
            "name": "passThresholdBps",
            "type": "u16"
          }
        ]
      }
    },
    {
      "name": "realmUpdated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "realm",
            "type": "pubkey"
          },
          {
            "name": "quorumBps",
            "type": "u16"
          },
          {
            "name": "passThresholdBps",
            "type": "u16"
          },
          {
            "name": "minWeightToPropose",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "voteCast",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "proposal",
            "type": "pubkey"
          },
          {
            "name": "voter",
            "type": "pubkey"
          },
          {
            "name": "choice",
            "type": {
              "defined": {
                "name": "voteChoice"
              }
            }
          },
          {
            "name": "rawAmount",
            "type": "u64"
          },
          {
            "name": "weight",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "voteChanged",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "proposal",
            "type": "pubkey"
          },
          {
            "name": "voter",
            "type": "pubkey"
          },
          {
            "name": "oldChoice",
            "type": {
              "defined": {
                "name": "voteChoice"
              }
            }
          },
          {
            "name": "newChoice",
            "type": {
              "defined": {
                "name": "voteChoice"
              }
            }
          }
        ]
      }
    },
    {
      "name": "voteChoice",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "yes"
          },
          {
            "name": "no"
          },
          {
            "name": "abstain"
          }
        ]
      }
    },
    {
      "name": "voteRecord",
      "docs": [
        "One vote per (proposal, voter). PDA seeds: `[VOTE_SEED, proposal, voter_owner]`.",
        "A second `init` on the same PDA fails, which is the duplicate-vote guard."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "proposal",
            "type": "pubkey"
          },
          {
            "name": "voter",
            "type": "pubkey"
          },
          {
            "name": "choice",
            "type": {
              "defined": {
                "name": "voteChoice"
              }
            }
          },
          {
            "name": "rawAmount",
            "type": "u64"
          },
          {
            "name": "weight",
            "type": "u64"
          },
          {
            "name": "votedAt",
            "type": "i64"
          },
          {
            "name": "changeCount",
            "type": "u8"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "reserved",
            "type": {
              "array": [
                "u8",
                16
              ]
            }
          }
        ]
      }
    },
    {
      "name": "voter",
      "docs": [
        "A member's deposit record. PDA seeds: `[VOTER_SEED, realm, owner]`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "realm",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "delegate",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "deposited",
            "type": "u64"
          },
          {
            "name": "lockUntil",
            "docs": [
              "Deposit cannot be withdrawn before this unix timestamp."
            ],
            "type": "i64"
          },
          {
            "name": "lastDepositAt",
            "docs": [
              "Unix timestamp of the latest deposit. Votes need `last_deposit_at <= proposal.voting_starts_at`."
            ],
            "type": "i64"
          },
          {
            "name": "activeProposals",
            "type": "u8"
          },
          {
            "name": "votesCast",
            "type": "u32"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "reserved",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "voterCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "realm",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "weightMode",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "linear"
          },
          {
            "name": "quadratic"
          }
        ]
      }
    },
    {
      "name": "withdrawn",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "realm",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "totalDeposited",
            "type": "u64"
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "proposalSeed",
      "type": "bytes",
      "value": "[112, 114, 111, 112, 111, 115, 97, 108]"
    },
    {
      "name": "realmSeed",
      "type": "bytes",
      "value": "[114, 101, 97, 108, 109]"
    },
    {
      "name": "vaultSeed",
      "type": "bytes",
      "value": "[118, 97, 117, 108, 116]"
    },
    {
      "name": "voterSeed",
      "type": "bytes",
      "value": "[118, 111, 116, 101, 114]"
    },
    {
      "name": "voteSeed",
      "type": "bytes",
      "value": "[118, 111, 116, 101]"
    }
  ]
};
